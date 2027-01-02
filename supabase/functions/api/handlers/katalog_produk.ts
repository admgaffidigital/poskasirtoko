/**
 * katalog_produk.ts — Handler Kategori, Produk (Multi-Varian & Multi-Satuan),
 * Upload Foto ke Supabase Storage, Import Massal, & Katalog Online Publik
 */

import {
  AppError,
  KODE,
  assertPeriodNotLocked,
  assertRole,
  auditLog,
  buildTokoInfo,
  cleanText,
  formatWib,
  getAdminDb,
  getPengaturanMap,
  nextAutoBarcode,
  nextDocNumber,
  readStockLocation,
  requireText,
  roundQty,
  toIntRp,
  type TenantContext,
  type TenantRow
} from '../../_shared/db.ts';
import { generateSortableId } from '../../_shared/crypto.ts';
import { HARGA_PRO_BULANAN_RP, type ResolvedTenantPlan } from '../../_shared/plans.ts';

// ----------------------------------------------------------------------------
// KATEGORI
// ----------------------------------------------------------------------------

export async function handleKategoriList(ctx: TenantContext) {
  const { data, error } = await ctx.db
    .from('kategori')
    .select('*')
    .eq('tenant_id', ctx.tenant.id)
    .eq('deleted', false)
    .order('urutan', { ascending: true })
    .order('nama', { ascending: true });

  if (error) throw new AppError(KODE.SERVER, error.message);
  return {
    items: (data || []).map((k) => ({
      ...k,
      created_at: formatWib(k.created_at),
      updated_at: formatWib(k.updated_at)
    }))
  };
}

export async function handleKategoriCreate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const nama = requireText(ctx.payload.nama, 'Nama Kategori', 1, 100);
  const parentId = cleanText(ctx.payload.parent_id, 80);
  const urutan = Math.round(Number(ctx.payload.urutan) || 0);

  const { data: existing } = await ctx.db
    .from('kategori')
    .select('id, nama, parent_id')
    .eq('tenant_id', ctx.tenant.id)
    .eq('deleted', false);

  const dup = (existing || []).find(
    (k) => String(k.parent_id || '') === parentId && String(k.nama || '').trim().toLowerCase() === nama.toLowerCase()
  );
  if (dup) throw new AppError(KODE.CONFLICT, `Kategori "${nama}" sudah ada.`);

  const id = generateSortableId('kat');
  const { data, error } = await ctx.db
    .from('kategori')
    .insert({ id, tenant_id: ctx.tenant.id, nama, parent_id: parentId, urutan, created_by: ctx.user.id })
    .select('*')
    .single();
  if (error || !data) throw new AppError(KODE.SERVER, error?.message || 'Gagal membuat kategori.');

  return { ...data, created_at: formatWib(data.created_at), updated_at: formatWib(data.updated_at) };
}

export async function handleKategoriUpdate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Kategori', 3, 80);
  const nama = requireText(ctx.payload.nama, 'Nama Kategori', 1, 100);
  const parentId = cleanText(ctx.payload.parent_id, 80);
  const urutan = Math.round(Number(ctx.payload.urutan) || 0);

  if (parentId && parentId === id) {
    throw new AppError(KODE.VALIDATION, 'Kategori tidak dapat menjadi induk dirinya sendiri.');
  }

  const { data: existing } = await ctx.db
    .from('kategori')
    .select('id, nama, parent_id')
    .eq('tenant_id', ctx.tenant.id)
    .eq('deleted', false);

  const current = (existing || []).find((k) => k.id === id);
  if (!current) throw new AppError(KODE.NOT_FOUND, 'Kategori tidak ditemukan.');

  const dup = (existing || []).find(
    (k) => k.id !== id && String(k.parent_id || '') === parentId && String(k.nama || '').trim().toLowerCase() === nama.toLowerCase()
  );
  if (dup) throw new AppError(KODE.CONFLICT, `Kategori "${nama}" sudah digunakan.`);

  const { data, error } = await ctx.db
    .from('kategori')
    .update({ nama, parent_id: parentId, urutan })
    .eq('tenant_id', ctx.tenant.id)
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throw new AppError(KODE.SERVER, error?.message || 'Gagal memperbarui kategori.');

  return { ...data, created_at: formatWib(data.created_at), updated_at: formatWib(data.updated_at) };
}

export async function handleKategoriDelete(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Kategori', 3, 80);

  const { count } = await ctx.db
    .from('produk')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', ctx.tenant.id)
    .eq('kategori_id', id)
    .eq('deleted', false);

  if ((count || 0) > 0) {
    throw new AppError(KODE.CONFLICT, `Kategori masih dipakai oleh ${count} produk. Pindahkan produk terlebih dahulu.`);
  }

  await ctx.db.from('kategori').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  return { pesan: 'Kategori berhasil dihapus.' };
}

// ----------------------------------------------------------------------------
// PRODUK
// ----------------------------------------------------------------------------

function formatProductRow(row: Record<string, unknown>, isKasir: boolean) {
  const lok = readStockLocation(row);
  return {
    ...row,
    hpp: isKasir ? null : toIntRp(row.hpp),
    harga_ritel: toIntRp(row.harga_ritel),
    harga_grosir: toIntRp(row.harga_grosir),
    min_grosir_qty: roundQty(row.min_grosir_qty),
    is_tinting: Boolean(row.is_tinting),
    rasio_hpp_tinta: isKasir ? null : Math.min(100, Math.max(0, Number(row.rasio_hpp_tinta ?? 65))),
    stok: lok.stok,
    stok_toko: lok.stok_toko,
    stok_gudang: lok.stok_gudang,
    stok_min: roundQty(row.stok_min),
    created_at: formatWib(row.created_at as string),
    updated_at: formatWib(row.updated_at as string)
  };
}

function formatVariantRow(row: Record<string, unknown>, isKasir: boolean) {
  const lok = readStockLocation(row);
  return {
    ...row,
    foto_url: String(row.foto_url || ''),
    hpp: isKasir ? null : toIntRp(row.hpp),
    harga_ritel: toIntRp(row.harga_ritel),
    harga_grosir: toIntRp(row.harga_grosir),
    stok: lok.stok,
    stok_toko: lok.stok_toko,
    stok_gudang: lok.stok_gudang,
    stok_min: roundQty(row.stok_min),
    created_at: formatWib(row.created_at as string),
    updated_at: formatWib(row.updated_at as string)
  };
}

export async function handleProdukList(ctx: TenantContext) {
  const p = ctx.payload;
  const isKasir = ctx.user.role === 'kasir';
  const semuaAktif = Boolean(p.semua_aktif);
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const maxLimit = semuaAktif ? 2500 : 500;
  const limit = Math.min(maxLimit, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));

  const [{ data: prods, error: pErr }, { data: vars }, { data: sats }, { data: kats }] = await Promise.all([
    ctx.db.from('produk').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false),
    ctx.db.from('varian').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false),
    ctx.db.from('satuan_konversi').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false),
    p.kategori_id
      ? ctx.db.from('kategori').select('id, parent_id').eq('tenant_id', ctx.tenant.id).eq('deleted', false)
      : Promise.resolve({ data: [] as Array<{ id: string; parent_id: string }> })
  ]);

  if (pErr) throw new AppError(KODE.SERVER, pErr.message);

  const varMap = new Map<string, Array<Record<string, unknown>>>();
  for (const v of vars || []) {
    const arr = varMap.get(v.produk_id) || [];
    arr.push(formatVariantRow(v, isKasir));
    varMap.set(v.produk_id, arr);
  }

  const satMap = new Map<string, Array<Record<string, unknown>>>();
  for (const s of sats || []) {
    const arr = satMap.get(s.produk_id) || [];
    arr.push({
      ...s,
      faktor: roundQty(s.faktor),
      harga_ritel: toIntRp(s.harga_ritel),
      harga_grosir: toIntRp(s.harga_grosir),
      created_at: formatWib(s.created_at),
      updated_at: formatWib(s.updated_at)
    });
    satMap.set(s.produk_id, arr);
  }

  const allowedKatIds = new Set<string>();
  if (p.kategori_id) {
    const targetKat = String(p.kategori_id);
    allowedKatIds.add(targetKat);
    for (const k of kats || []) {
      if (k.parent_id === targetKat) allowedKatIds.add(k.id);
    }
  }

  const q = cleanText(p.q || p.cari, 120).toLowerCase();
  const statusFilter = cleanText(p.status, 20).toLowerCase();
  const filterStok = cleanText(p.filter_stok, 20).toLowerCase();
  const aktifSaja = p.aktif_saja === true || semuaAktif;

  let enriched = (prods || []).map((row) => {
    const formatted = formatProductRow(row, isKasir);
    const vList = varMap.get(row.id) || [];
    const sList = satMap.get(row.id) || [];
    if (formatted.punya_varian && vList.length > 0) {
      let totToko = 0;
      let totGdg = 0;
      for (const v of vList) {
        if (v.aktif !== false) {
          totToko += Number(v.stok_toko || 0);
          totGdg += Number(v.stok_gudang || 0);
        }
      }
      formatted.stok_toko = roundQty(totToko);
      formatted.stok_gudang = roundQty(totGdg);
      formatted.stok = roundQty(totToko + totGdg);
    }
    return { ...formatted, varian: vList, satuan_konversi: sList };
  });

  if (aktifSaja || statusFilter === 'aktif') {
    enriched = enriched.filter((it) => it.aktif !== false);
  } else if (statusFilter === 'nonaktif') {
    enriched = enriched.filter((it) => it.aktif === false);
  }

  if (allowedKatIds.size > 0) {
    enriched = enriched.filter((it) => allowedKatIds.has(String(it.kategori_id || '')));
  }

  if (filterStok === 'menipis') {
    enriched = enriched.filter((it) => it.stok > 0 && it.stok <= it.stok_min);
  } else if (filterStok === 'habis') {
    enriched = enriched.filter((it) => it.stok <= 0);
  } else if (filterStok === 'tersedia') {
    enriched = enriched.filter((it) => it.stok > 0);
  }

  if (q) {
    enriched = enriched.filter((it) => {
      if (
        String(it.nama || '').toLowerCase().includes(q) ||
        String(it.sku || '').toLowerCase().includes(q) ||
        String(it.barcode || '').toLowerCase().includes(q)
      ) {
        return true;
      }
      return it.varian.some(
        (v) =>
          String(v.nama_varian || '').toLowerCase().includes(q) ||
          String(v.sku || '').toLowerCase().includes(q) ||
          String(v.barcode || '').toLowerCase().includes(q)
      );
    });
  }

  const sort = cleanText(p.sort || 'terbaru', 20);
  enriched.sort((a, b) => {
    if (sort === 'terlama') return String(a.created_at).localeCompare(String(b.created_at));
    if (sort === 'nama_asc') return String(a.nama).localeCompare(String(b.nama));
    if (sort === 'nama_desc') return String(b.nama).localeCompare(String(a.nama));
    if (sort === 'stok_asc') return a.stok - b.stok;
    if (sort === 'stok_desc') return b.stok - a.stok;
    if (sort === 'harga_asc') return a.harga_ritel - b.harga_ritel;
    if (sort === 'harga_desc') return b.harga_ritel - a.harga_ritel;
    return String(b.created_at).localeCompare(String(a.created_at));
  });

  const total = enriched.length;
  const start = (page - 1) * limit;
  const items = enriched.slice(start, start + limit);
  return { items, total, page, limit, has_more: start + items.length < total };
}

export async function handleProdukCreate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const nama = requireText(p.nama, 'Nama Produk', 1, 200);
  const satuanDasar = requireText(p.satuan_dasar, 'Satuan Dasar', 1, 30).toUpperCase();
  const hpp = Math.max(0, toIntRp(p.hpp, 0));
  const hargaRitel = Math.max(0, toIntRp(p.harga_ritel, 0));
  const hargaGrosir = p.harga_grosir !== undefined && p.harga_grosir !== '' ? Math.max(0, toIntRp(p.harga_grosir, hargaRitel)) : hargaRitel;
  const minGrosirQty = Math.max(1, roundQty(p.min_grosir_qty || 1));
  const stokMin = Math.max(0, roundQty(p.stok_min || 0));
  const punyaVarian = Boolean(p.punya_varian) && Array.isArray(p.varian) && p.varian.length > 0;
  const satKonvInput = Array.isArray(p.satuan_konversi) ? p.satuan_konversi : [];
  const aktif = p.aktif !== false;

  // Enforcement Paket Basic (Gratis): maks 150 produk aktif, tanpa multi-varian / multi-satuan
  if (!ctx.resolved.isPro) {
    const maxProd = ctx.resolved.limits.maxActiveProducts ?? 150;
    if (aktif) {
      const { count } = await ctx.db
        .from('produk')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', ctx.tenant.id)
        .eq('deleted', false)
        .eq('aktif', true);
      if ((count || 0) >= maxProd) {
        throw new AppError(
          KODE.PLAN_LIMIT_REACHED,
          `Paket Basic dibatasi maksimal ${maxProd} produk aktif. Upgrade ke Bisnis Pro (Rp ${HARGA_PRO_BULANAN_RP.toLocaleString('id-ID')}/bln) untuk produk tanpa batas!`,
          { limit: maxProd, required_plan: 'pro' }
        );
      }
    }
    if (punyaVarian) {
      throw new AppError(KODE.PLAN_REQUIRED, 'Fitur Produk Multi-Varian tersedia di Paket Bisnis Pro / Toko Prioritas (Promo Rp 99.000/bln).');
    }
    if (satKonvInput.length > 0) {
      throw new AppError(KODE.PLAN_REQUIRED, 'Fitur Multi-Satuan Konversi tersedia di Paket Bisnis Pro / Toko Prioritas (Promo Rp 99.000/bln).');
    }
  }

  if (hargaRitel < hpp || hargaGrosir < hpp) {
    throw new AppError(KODE.HARGA_DI_BAWAH_HPP, 'Harga jual ritel dan grosir tidak boleh lebih rendah dari HPP modal.');
  }

  const sku = cleanText(p.sku, 60) || (await nextDocNumber(ctx.db, ctx.tenant.id, 'SKU', true));
  const barcode = cleanText(p.barcode, 60) || (await nextAutoBarcode(ctx.db, ctx.tenant.id));

  let stokToko = p.stok_toko !== undefined ? Math.max(0, roundQty(p.stok_toko)) : Math.max(0, roundQty(p.stok || 0));
  let stokGudang = p.stok_gudang !== undefined ? Math.max(0, roundQty(p.stok_gudang)) : 0;
  let stokTotal = roundQty(stokToko + stokGudang);

  const varianRows: Array<Record<string, unknown>> = [];
  if (punyaVarian) {
    stokToko = 0;
    stokGudang = 0;
    const rawVars = p.varian as Array<Record<string, unknown>>;
    for (let i = 0; i < rawVars.length; i++) {
      const v = rawVars[i];
      const vNama = requireText(v.nama_varian, `Nama Varian #${i + 1}`, 1, 120);
      const vHpp = v.hpp !== undefined && v.hpp !== '' ? Math.max(0, toIntRp(v.hpp, hpp)) : hpp;
      const vRitel = v.harga_ritel !== undefined && v.harga_ritel !== '' ? Math.max(0, toIntRp(v.harga_ritel, hargaRitel)) : hargaRitel;
      const vGrosir = v.harga_grosir !== undefined && v.harga_grosir !== '' ? Math.max(0, toIntRp(v.harga_grosir, vRitel)) : vRitel;
      if (vRitel < vHpp || vGrosir < vHpp) {
        throw new AppError(KODE.HARGA_DI_BAWAH_HPP, `Harga varian "${vNama}" tidak boleh lebih rendah dari HPP.`);
      }
      const vToko = v.stok_toko !== undefined ? Math.max(0, roundQty(v.stok_toko)) : Math.max(0, roundQty(v.stok || 0));
      const vGdg = v.stok_gudang !== undefined ? Math.max(0, roundQty(v.stok_gudang)) : 0;
      const vStok = roundQty(vToko + vGdg);
      const vAktif = v.aktif !== false;
      if (vAktif) {
        stokToko = roundQty(stokToko + vToko);
        stokGudang = roundQty(stokGudang + vGdg);
      }
      varianRows.push({
        id: generateSortableId('var'),
        tenant_id: ctx.tenant.id,
        nama_varian: vNama,
        sku: cleanText(v.sku, 60) || `${sku}-V${i + 1}`,
        barcode: cleanText(v.barcode, 60) || (await nextAutoBarcode(ctx.db, ctx.tenant.id)),
        hpp: vHpp,
        harga_ritel: vRitel,
        harga_grosir: vGrosir,
        stok: vStok,
        stok_toko: vToko,
        stok_gudang: vGdg,
        stok_min: Math.max(0, roundQty(v.stok_min || 0)),
        foto_url: ctx.resolved.isPro ? cleanText(v.foto_url, 500) : '',
        aktif: vAktif,
        created_by: ctx.user.id
      });
    }
    stokTotal = roundQty(stokToko + stokGudang);
  }

  const satRows: Array<Record<string, unknown>> = [];
  for (let i = 0; i < satKonvInput.length; i++) {
    const s = satKonvInput[i] as Record<string, unknown>;
    const satNama = requireText(s.satuan, `Satuan Konversi #${i + 1}`, 1, 30).toUpperCase();
    const faktor = roundQty(s.faktor);
    if (faktor < 0.001) throw new AppError(KODE.VALIDATION, `Faktor konversi ${satNama} harus >= 0.001.`);
    const sRitel = Math.max(0, toIntRp(s.harga_ritel, 0));
    const sGrosir = s.harga_grosir !== undefined && s.harga_grosir !== '' ? Math.max(0, toIntRp(s.harga_grosir, sRitel)) : sRitel;
    const hppSatuan = Math.round(hpp * faktor);
    if (sRitel < hppSatuan || sGrosir < hppSatuan) {
      throw new AppError(KODE.HARGA_DI_BAWAH_HPP, `Harga satuan ${satNama} tidak boleh lebih rendah dari HPP (${hppSatuan}).`);
    }
    satRows.push({
      id: generateSortableId('sat'),
      tenant_id: ctx.tenant.id,
      satuan: satNama,
      faktor,
      barcode: cleanText(s.barcode, 60) || (await nextAutoBarcode(ctx.db, ctx.tenant.id)),
      harga_ritel: sRitel,
      harga_grosir: sGrosir,
      created_by: ctx.user.id
    });
  }

  if (stokTotal > 0) {
    await assertPeriodNotLocked(ctx.db, ctx.tenant.id);
  }

  const prodId = generateSortableId('prd');
  const isTinting = Boolean(p.is_tinting);
  const rasioHppTintaRaw = Number(p.rasio_hpp_tinta);
  const rasioHppTinta = Number.isFinite(rasioHppTintaRaw) ? Math.min(100, Math.max(0, Math.round(rasioHppTintaRaw * 100) / 100)) : 65;

  const { data: prodBaru, error: pErr } = await ctx.db
    .from('produk')
    .insert({
      id: prodId,
      tenant_id: ctx.tenant.id,
      sku,
      barcode,
      nama,
      kategori_id: cleanText(p.kategori_id, 80),
      satuan_dasar: satuanDasar,
      hpp,
      harga_ritel: hargaRitel,
      harga_grosir: hargaGrosir,
      min_grosir_qty: minGrosirQty,
      stok: stokTotal,
      stok_toko: stokToko,
      stok_gudang: stokGudang,
      stok_min: stokMin,
      punya_varian: punyaVarian,
      is_tinting: isTinting,
      rasio_hpp_tinta: rasioHppTinta,
      foto_url: ctx.resolved.isPro ? cleanText(p.foto_url, 500) : '',
      aktif,
      created_by: ctx.user.id
    })
    .select('*')
    .single();

  if (pErr || !prodBaru) throw new AppError(KODE.SERVER, pErr?.message || 'Gagal menambah produk.');

  if (varianRows.length > 0) {
    await ctx.db.from('varian').insert(varianRows.map((v) => ({ ...v, produk_id: prodId })));
  }
  if (satRows.length > 0) {
    await ctx.db.from('satuan_konversi').insert(satRows.map((s) => ({ ...s, produk_id: prodId })));
  }

  // Kartu stok awal
  const kartuRows: Array<Record<string, unknown>> = [];
  if (punyaVarian) {
    for (const v of varianRows) {
      if (Number(v.stok_toko) > 0) {
        kartuRows.push({
          id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: prodId, varian_id: v.id,
          tipe: 'koreksi', qty: v.stok_toko, saldo: v.stok, hpp: v.hpp, ref_id: 'STOK-AWAL',
          user_id: ctx.user.id, keterangan: 'Stok awal toko', lokasi: 'toko',
          saldo_toko: v.stok_toko, saldo_gudang: v.stok_gudang, created_by: ctx.user.id
        });
      }
      if (Number(v.stok_gudang) > 0) {
        kartuRows.push({
          id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: prodId, varian_id: v.id,
          tipe: 'koreksi', qty: v.stok_gudang, saldo: v.stok, hpp: v.hpp, ref_id: 'STOK-AWAL',
          user_id: ctx.user.id, keterangan: 'Stok awal gudang', lokasi: 'gudang',
          saldo_toko: v.stok_toko, saldo_gudang: v.stok_gudang, created_by: ctx.user.id
        });
      }
    }
  } else {
    if (stokToko > 0) {
      kartuRows.push({
        id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: prodId, varian_id: '',
        tipe: 'koreksi', qty: stokToko, saldo: stokTotal, hpp, ref_id: 'STOK-AWAL',
        user_id: ctx.user.id, keterangan: 'Stok awal toko', lokasi: 'toko',
        saldo_toko: stokToko, saldo_gudang: stokGudang, created_by: ctx.user.id
      });
    }
    if (stokGudang > 0) {
      kartuRows.push({
        id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: prodId, varian_id: '',
        tipe: 'koreksi', qty: stokGudang, saldo: stokTotal, hpp, ref_id: 'STOK-AWAL',
        user_id: ctx.user.id, keterangan: 'Stok awal gudang', lokasi: 'gudang',
        saldo_toko: stokToko, saldo_gudang: stokGudang, created_by: ctx.user.id
      });
    }
  }
  if (kartuRows.length > 0) {
    await ctx.db.from('kartu_stok').insert(kartuRows);
  }

  return formatProductRow(prodBaru, false);
}

export async function handleProdukUpdate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const id = requireText(p.id, 'ID Produk', 3, 80);

  const { data: oldProd } = await ctx.db
    .from('produk')
    .select('*')
    .eq('tenant_id', ctx.tenant.id)
    .eq('id', id)
    .eq('deleted', false)
    .maybeSingle();
  if (!oldProd) throw new AppError(KODE.NOT_FOUND, 'Produk tidak ditemukan.');

  const nama = p.nama !== undefined ? requireText(p.nama, 'Nama Produk', 1, 200) : oldProd.nama;
  const satuanDasar = p.satuan_dasar !== undefined ? requireText(p.satuan_dasar, 'Satuan Dasar', 1, 30).toUpperCase() : oldProd.satuan_dasar;
  const hpp = p.hpp !== undefined ? Math.max(0, toIntRp(p.hpp, 0)) : toIntRp(oldProd.hpp);
  const hargaRitel = p.harga_ritel !== undefined ? Math.max(0, toIntRp(p.harga_ritel, 0)) : toIntRp(oldProd.harga_ritel);
  const hargaGrosir = p.harga_grosir !== undefined ? Math.max(0, toIntRp(p.harga_grosir, hargaRitel)) : toIntRp(oldProd.harga_grosir);
  const minGrosirQty = p.min_grosir_qty !== undefined ? Math.max(1, roundQty(p.min_grosir_qty)) : roundQty(oldProd.min_grosir_qty);
  const stokMin = p.stok_min !== undefined ? Math.max(0, roundQty(p.stok_min)) : roundQty(oldProd.stok_min);
  const aktif = p.aktif !== undefined ? Boolean(p.aktif) : Boolean(oldProd.aktif);
  const punyaVarian = p.punya_varian !== undefined ? Boolean(p.punya_varian) : Boolean(oldProd.punya_varian);
  const isTinting = p.is_tinting !== undefined ? Boolean(p.is_tinting) : Boolean(oldProd.is_tinting);
  const rasioHppTintaRaw = p.rasio_hpp_tinta !== undefined ? Number(p.rasio_hpp_tinta) : Number(oldProd.rasio_hpp_tinta ?? 65);
  const rasioHppTinta = Number.isFinite(rasioHppTintaRaw) ? Math.min(100, Math.max(0, Math.round(rasioHppTintaRaw * 100) / 100)) : 65;

  if (!ctx.resolved.isPro) {
    if (!oldProd.aktif && aktif) {
      const maxProd = ctx.resolved.limits.maxActiveProducts ?? 150;
      const { count } = await ctx.db
        .from('produk')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', ctx.tenant.id)
        .eq('deleted', false)
        .eq('aktif', true);
      if ((count || 0) >= maxProd) {
        throw new AppError(KODE.PLAN_LIMIT_REACHED, `Batas maksimal ${maxProd} produk aktif untuk Paket Basic tercapai.`);
      }
    }
    if (Array.isArray(p.varian) && p.varian.length > 0 && !oldProd.punya_varian) {
      throw new AppError(KODE.PLAN_REQUIRED, 'Fitur Multi-Varian tersedia di Paket Bisnis Pro.');
    }
    if (Array.isArray(p.satuan_konversi) && p.satuan_konversi.length > 0) {
      throw new AppError(KODE.PLAN_REQUIRED, 'Fitur Multi-Satuan tersedia di Paket Bisnis Pro.');
    }
  }

  if (hargaRitel < hpp || hargaGrosir < hpp) {
    throw new AppError(KODE.HARGA_DI_BAWAH_HPP, 'Harga jual tidak boleh lebih rendah dari HPP.');
  }

  const updateFields: Record<string, unknown> = {
    nama,
    sku: p.sku !== undefined ? cleanText(p.sku, 60) || oldProd.sku : oldProd.sku,
    barcode: p.barcode !== undefined ? cleanText(p.barcode, 60) || oldProd.barcode : oldProd.barcode,
    kategori_id: p.kategori_id !== undefined ? cleanText(p.kategori_id, 80) : oldProd.kategori_id,
    satuan_dasar: satuanDasar,
    hpp,
    harga_ritel: hargaRitel,
    harga_grosir: hargaGrosir,
    min_grosir_qty: minGrosirQty,
    stok_min: stokMin,
    punya_varian: punyaVarian,
    is_tinting: isTinting,
    rasio_hpp_tinta: rasioHppTinta,
    aktif
  };
  if (p.foto_url !== undefined && ctx.resolved.isPro) {
    updateFields.foto_url = cleanText(p.foto_url, 500);
  }

  // Izinkan penyesuaian stok langsung di paket Basic (karena modul Opname/Pembelian khusus Pro)
  if (!ctx.resolved.isPro && !punyaVarian && (p.stok !== undefined || p.stok_toko !== undefined)) {
    const newStokToko = Math.max(0, roundQty(p.stok_toko !== undefined ? p.stok_toko : p.stok));
    const oldLok = readStockLocation(oldProd);
    updateFields.stok_toko = newStokToko;
    updateFields.stok_gudang = oldLok.stok_gudang;
    updateFields.stok = roundQty(newStokToko + oldLok.stok_gudang);
  }

  // Sinkronisasi varian jika array p.varian dikirim
  if (Array.isArray(p.varian)) {
    const { data: oldVars } = await ctx.db
      .from('varian')
      .select('*')
      .eq('tenant_id', ctx.tenant.id)
      .eq('produk_id', id)
      .eq('deleted', false);
    const oldMap = new Map((oldVars || []).map((v) => [v.id, v]));
    const keepIds = new Set<string>();
    const obsoleteVarPhotos: string[] = [];
    const kartuRows: Array<Record<string, unknown>> = [];
    let totToko = 0;
    let totGdg = 0;

    for (let i = 0; i < p.varian.length; i++) {
      const v = p.varian[i] as Record<string, unknown>;
      const vNama = requireText(v.nama_varian, `Nama Varian #${i + 1}`, 1, 120);
      const vHpp = v.hpp !== undefined && v.hpp !== '' ? Math.max(0, toIntRp(v.hpp, hpp)) : hpp;
      const vRitel = v.harga_ritel !== undefined && v.harga_ritel !== '' ? Math.max(0, toIntRp(v.harga_ritel, hargaRitel)) : hargaRitel;
      const vGrosir = v.harga_grosir !== undefined && v.harga_grosir !== '' ? Math.max(0, toIntRp(v.harga_grosir, vRitel)) : vRitel;
      if (vRitel < vHpp || vGrosir < vHpp) {
        throw new AppError(KODE.HARGA_DI_BAWAH_HPP, `Harga varian "${vNama}" tidak boleh lebih rendah dari HPP.`);
      }
      const vToko = v.stok_toko !== undefined ? Math.max(0, roundQty(v.stok_toko)) : Math.max(0, roundQty(v.stok || 0));
      const vGdg = v.stok_gudang !== undefined ? Math.max(0, roundQty(v.stok_gudang)) : 0;
      const vStok = roundQty(vToko + vGdg);
      const vAktif = v.aktif !== false;

      if (v.id && oldMap.has(String(v.id))) {
        const vid = String(v.id);
        const prev = oldMap.get(vid)!;
        const prevLok = readStockLocation(prev);
        keepIds.add(vid);
        const dToko = roundQty(vToko - prevLok.stok_toko);
        const dGdg = roundQty(vGdg - prevLok.stok_gudang);
        if (dToko !== 0 || dGdg !== 0) {
          await assertPeriodNotLocked(ctx.db, ctx.tenant.id);
          if (dToko !== 0) {
            kartuRows.push({
              id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: id, varian_id: vid,
              tipe: 'koreksi', qty: dToko, saldo: vStok, hpp: vHpp, ref_id: `EDIT-VAR-${vid.slice(-6)}`,
              user_id: ctx.user.id, keterangan: `Edit varian ${vNama} (toko)`, lokasi: 'toko',
              saldo_toko: vToko, saldo_gudang: vGdg, created_by: ctx.user.id
            });
          }
          if (dGdg !== 0) {
            kartuRows.push({
              id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: id, varian_id: vid,
              tipe: 'koreksi', qty: dGdg, saldo: vStok, hpp: vHpp, ref_id: `EDIT-VAR-${vid.slice(-6)}`,
              user_id: ctx.user.id, keterangan: `Edit varian ${vNama} (gudang)`, lokasi: 'gudang',
              saldo_toko: vToko, saldo_gudang: vGdg, created_by: ctx.user.id
            });
          }
        }
        const nextVarFoto = v.foto_url !== undefined && ctx.resolved.isPro
          ? cleanText(v.foto_url, 500)
          : String(prev.foto_url || '');
        if (prev.foto_url && nextVarFoto !== String(prev.foto_url)) {
          obsoleteVarPhotos.push(String(prev.foto_url));
        }
        await ctx.db
          .from('varian')
          .update({
            nama_varian: vNama,
            sku: cleanText(v.sku, 60) || prev.sku,
            barcode: cleanText(v.barcode, 60) || prev.barcode,
            hpp: vHpp,
            harga_ritel: vRitel,
            harga_grosir: vGrosir,
            stok: vStok,
            stok_toko: vToko,
            stok_gudang: vGdg,
            stok_min: Math.max(0, roundQty(v.stok_min ?? prev.stok_min)),
            foto_url: nextVarFoto,
            aktif: vAktif
          })
          .eq('tenant_id', ctx.tenant.id)
          .eq('id', vid);
      } else {
        const vid = generateSortableId('var');
        keepIds.add(vid);
        if (vStok > 0) await assertPeriodNotLocked(ctx.db, ctx.tenant.id);
        await ctx.db.from('varian').insert({
          id: vid,
          tenant_id: ctx.tenant.id,
          produk_id: id,
          nama_varian: vNama,
          sku: cleanText(v.sku, 60) || `${updateFields.sku}-V${i + 1}`,
          barcode: cleanText(v.barcode, 60) || (await nextAutoBarcode(ctx.db, ctx.tenant.id)),
          hpp: vHpp,
          harga_ritel: vRitel,
          harga_grosir: vGrosir,
          stok: vStok,
          stok_toko: vToko,
          stok_gudang: vGdg,
          stok_min: Math.max(0, roundQty(v.stok_min || 0)),
          foto_url: ctx.resolved.isPro ? cleanText(v.foto_url, 500) : '',
          aktif: vAktif,
          created_by: ctx.user.id
        });
        if (vToko > 0) {
          kartuRows.push({
            id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: id, varian_id: vid,
            tipe: 'koreksi', qty: vToko, saldo: vStok, hpp: vHpp, ref_id: `EDIT-VAR-${vid.slice(-6)}`,
            user_id: ctx.user.id, keterangan: `Varian baru ${vNama} (toko)`, lokasi: 'toko',
            saldo_toko: vToko, saldo_gudang: vGdg, created_by: ctx.user.id
          });
        }
        if (vGdg > 0) {
          kartuRows.push({
            id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: id, varian_id: vid,
            tipe: 'koreksi', qty: vGdg, saldo: vStok, hpp: vHpp, ref_id: `EDIT-VAR-${vid.slice(-6)}`,
            user_id: ctx.user.id, keterangan: `Varian baru ${vNama} (gudang)`, lokasi: 'gudang',
            saldo_toko: vToko, saldo_gudang: vGdg, created_by: ctx.user.id
          });
        }
      }

      if (vAktif) {
        totToko = roundQty(totToko + vToko);
        totGdg = roundQty(totGdg + vGdg);
      }
    }

    for (const [vid, prev] of oldMap.entries()) {
      if (!keepIds.has(vid)) {
        const prevLok = readStockLocation(prev);
        if (prevLok.stok > 0) {
          await assertPeriodNotLocked(ctx.db, ctx.tenant.id);
          if (prevLok.stok_toko > 0) {
            kartuRows.push({
              id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: id, varian_id: vid,
              tipe: 'koreksi', qty: -prevLok.stok_toko, saldo: 0, hpp: prev.hpp, ref_id: `HAPUS-VAR-${vid.slice(-6)}`,
              user_id: ctx.user.id, keterangan: `Hapus varian ${prev.nama_varian}`, lokasi: 'toko',
              saldo_toko: 0, saldo_gudang: prevLok.stok_gudang, created_by: ctx.user.id
            });
          }
          if (prevLok.stok_gudang > 0) {
            kartuRows.push({
              id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: id, varian_id: vid,
              tipe: 'koreksi', qty: -prevLok.stok_gudang, saldo: 0, hpp: prev.hpp, ref_id: `HAPUS-VAR-${vid.slice(-6)}`,
              user_id: ctx.user.id, keterangan: `Hapus varian ${prev.nama_varian}`, lokasi: 'gudang',
              saldo_toko: 0, saldo_gudang: 0, created_by: ctx.user.id
            });
          }
        }
        if (prev.foto_url) obsoleteVarPhotos.push(String(prev.foto_url));
        await ctx.db.from('varian').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', vid);
      }
    }

    if (kartuRows.length > 0) await ctx.db.from('kartu_stok').insert(kartuRows);
    for (const oldUrl of obsoleteVarPhotos) {
      await deleteStoragePhotoIfUnused(ctx, oldUrl);
    }
    updateFields.stok_toko = punyaVarian ? totToko : 0;
    updateFields.stok_gudang = punyaVarian ? totGdg : 0;
    updateFields.stok = punyaVarian ? roundQty(totToko + totGdg) : 0;
  }

  // Sinkronisasi satuan konversi jika dikirim
  if (Array.isArray(p.satuan_konversi)) {
    await ctx.db.from('satuan_konversi').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('produk_id', id);
    const newSats: Array<Record<string, unknown>> = [];
    for (const rawS of p.satuan_konversi as Array<Record<string, unknown>>) {
      const satNama = requireText(rawS.satuan, 'Satuan Konversi', 1, 30).toUpperCase();
      const faktor = roundQty(rawS.faktor);
      if (faktor < 0.001) throw new AppError(KODE.VALIDATION, `Faktor konversi ${satNama} harus >= 0.001.`);
      const sRitel = Math.max(0, toIntRp(rawS.harga_ritel, 0));
      const sGrosir = rawS.harga_grosir !== undefined && rawS.harga_grosir !== '' ? Math.max(0, toIntRp(rawS.harga_grosir, sRitel)) : sRitel;
      if (sRitel < Math.round(hpp * faktor) || sGrosir < Math.round(hpp * faktor)) {
        throw new AppError(KODE.HARGA_DI_BAWAH_HPP, `Harga satuan ${satNama} lebih rendah dari HPP.`);
      }
      newSats.push({
        id: generateSortableId('sat'),
        tenant_id: ctx.tenant.id,
        produk_id: id,
        satuan: satNama,
        faktor,
        barcode: cleanText(rawS.barcode, 60) || (await nextAutoBarcode(ctx.db, ctx.tenant.id)),
        harga_ritel: sRitel,
        harga_grosir: sGrosir,
        created_by: ctx.user.id
      });
    }
    if (newSats.length > 0) await ctx.db.from('satuan_konversi').insert(newSats);
  }

  const { data: updated, error } = await ctx.db
    .from('produk')
    .update(updateFields)
    .eq('tenant_id', ctx.tenant.id)
    .eq('id', id)
    .select('*')
    .single();
  if (error || !updated) throw new AppError(KODE.SERVER, error?.message || 'Gagal memperbarui produk.');

  if (oldProd.foto_url && updated.foto_url !== oldProd.foto_url) {
    await deleteStoragePhotoIfUnused(ctx, oldProd.foto_url, id);
  }

  return formatProductRow(updated, false);
}

async function deleteStoragePhotoIfUnused(
  ctx: TenantContext,
  fotoUrl: string | null | undefined,
  excludeProdukId = ''
): Promise<void> {
  const url = String(fotoUrl || '').trim();
  const marker = '/storage/v1/object/public/product-photos/';
  const idx = url.indexOf(marker);
  if (idx === -1) return;

  const rawPath = decodeURIComponent(url.slice(idx + marker.length).split('?')[0]);
  const kodePrefix = `${ctx.tenant.kode_toko}/`;
  const idPrefix = `${ctx.tenant.id}/`;
  // Proteksi isolasi ketat: hanya boleh menghapus file di folder milik tenant sendiri
  if (!rawPath.startsWith(kodePrefix) && !rawPath.startsWith(idPrefix)) return;

  try {
    let qProd = ctx.db
      .from('produk')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', ctx.tenant.id)
      .eq('deleted', false)
      .eq('foto_url', url);
    if (excludeProdukId) qProd = qProd.neq('id', excludeProdukId);

    const qVar = ctx.db
      .from('varian')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', ctx.tenant.id)
      .eq('deleted', false)
      .eq('foto_url', url);

    const [{ count: countProd }, { count: countVar }] = await Promise.all([qProd, qVar]);
    if ((countProd || 0) + (countVar || 0) > 0) return;

    await ctx.db.storage.from('product-photos').remove([rawPath]);
  } catch (_) {
    // Jangan gagalkan transaksi utama bila pembersihan storage sementara terganggu
  }
}

export async function handleProdukDelete(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Produk', 3, 80);

  const [{ data: prevProd }, { data: prevVars }] = await Promise.all([
    ctx.db
      .from('produk')
      .select('foto_url')
      .eq('tenant_id', ctx.tenant.id)
      .eq('id', id)
      .eq('deleted', false)
      .maybeSingle(),
    ctx.db
      .from('varian')
      .select('foto_url')
      .eq('tenant_id', ctx.tenant.id)
      .eq('produk_id', id)
      .eq('deleted', false)
  ]);

  await Promise.all([
    ctx.db.from('produk').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', id),
    ctx.db.from('varian').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('produk_id', id),
    ctx.db.from('satuan_konversi').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('produk_id', id)
  ]);

  const photosToClean = new Set<string>();
  if (prevProd?.foto_url) photosToClean.add(String(prevProd.foto_url));
  for (const pv of prevVars || []) {
    if (pv.foto_url) photosToClean.add(String(pv.foto_url));
  }
  for (const url of photosToClean) {
    await deleteStoragePhotoIfUnused(ctx, url, id);
  }

  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'produk_delete', 'PRODUK', id);
  return { pesan: 'Produk berhasil dihapus.' };
}

export async function handleProdukUploadFoto(ctx: TenantContext) {
  const rawBase64 = cleanText(ctx.payload.base64, 7_000_000);
  if (!rawBase64) throw new AppError(KODE.VALIDATION, 'Data gambar base64 wajib diisi.');

  let mimeType = cleanText(ctx.payload.mime_type, 50) || 'image/webp';
  let pureBase64 = rawBase64;
  const dataUriMatch = rawBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (dataUriMatch) {
    mimeType = dataUriMatch[1].toLowerCase();
    pureBase64 = dataUriMatch[2];
  }
  if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mimeType)) {
    throw new AppError(KODE.VALIDATION, 'Format foto harus WebP, JPG, atau PNG.');
  }
  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';

  const binStr = atob(pureBase64);
  if (binStr.length > 5 * 1024 * 1024) {
    throw new AppError(KODE.VALIDATION, 'Ukuran foto melebihi batas 5 MB.');
  }
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);

  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const baseName = cleanText(ctx.payload.nama_file, 60)
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 40) || 'foto';
  const filePath = `${ctx.tenant.kode_toko}/produk/${generateSortableId('img')}_${baseName}.${ext}`;

  const { error: upErr } = await ctx.db.storage.from('product-photos').upload(filePath, bytes, {
    contentType: mimeType,
    cacheControl: '31536000',
    upsert: true
  });
  if (upErr) throw new AppError(KODE.SERVER, `Gagal mengunggah foto: ${upErr.message}`);

  const { data: pub } = ctx.db.storage.from('product-photos').getPublicUrl(filePath);
  const publicUrl = pub.publicUrl;

  const oldFotoUrl = cleanText(ctx.payload.old_foto_url, 600);
  if (oldFotoUrl && oldFotoUrl !== publicUrl) {
    await deleteStoragePhotoIfUnused(ctx, oldFotoUrl);
  }

  return {
    pesan: 'Foto berhasil diunggah.',
    file_id: filePath,
    foto_url: publicUrl,
    view_url: publicUrl,
    nama_file: `${baseName}.${ext}`
  };
}

export async function handleProdukImportMassal(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const items = ctx.payload.items;
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError(KODE.VALIDATION, 'Daftar barang import tidak boleh kosong.');
  }
  if (items.length > 500) {
    throw new AppError(KODE.VALIDATION, 'Maksimal 500 baris per sekali import massal.');
  }
  const opsi = (ctx.payload.opsi && typeof ctx.payload.opsi === 'object' ? ctx.payload.opsi : {}) as Record<string, unknown>;
  const perbaruiHarga = opsi.perbarui_harga !== false;
  const perbaruiInfo = opsi.perbarui_info !== false;
  const perbaruiStok = opsi.perbarui_stok === true;
  const buatKatAuto = opsi.buat_kategori_otomatis !== false;

  if (perbaruiStok) await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  const [{ data: katRows }, { data: prodRows }] = await Promise.all([
    ctx.db.from('kategori').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false),
    ctx.db.from('produk').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false)
  ]);

  const katByNama = new Map((katRows || []).map((k) => [String(k.nama).trim().toLowerCase(), k]));
  const prodById = new Map((prodRows || []).map((pr) => [pr.id, pr]));
  const prodBySku = new Map((prodRows || []).filter((pr) => pr.sku).map((pr) => [String(pr.sku).toLowerCase(), pr]));

  let ditambah = 0;
  let diperbarui = 0;
  let kategoriDibuat = 0;
  let dilewati = 0;
  const gagal: Array<{ baris: number; pesan: string }> = [];

  for (let i = 0; i < items.length; i++) {
    const row = items[i] as Record<string, unknown>;
    const baris = Number(row._baris) || i + 1;
    try {
      const nama = cleanText(row.nama || row.nama_produk, 200);
      if (!nama) throw new Error('Nama produk kosong.');
      const sku = cleanText(row.sku, 60);
      const hpp = Math.max(0, toIntRp(row.hpp, 0));
      const ritel = Math.max(0, toIntRp(row.harga_ritel, 0));
      const grosir = row.harga_grosir !== undefined && row.harga_grosir !== '' ? Math.max(0, toIntRp(row.harga_grosir, ritel)) : ritel;
      if (ritel < hpp || grosir < hpp) throw new Error('Harga jual lebih rendah dari HPP.');

      let katId = cleanText(row.kategori_id, 80);
      const katNama = cleanText(row.kategori || row.kategori_nama, 100);
      if (!katId && katNama) {
        const existingKat = katByNama.get(katNama.toLowerCase());
        if (existingKat) {
          katId = existingKat.id;
        } else if (buatKatAuto) {
          const newKatId = generateSortableId('kat');
          const { data: nk } = await ctx.db
            .from('kategori')
            .insert({ id: newKatId, tenant_id: ctx.tenant.id, nama: katNama, parent_id: '', urutan: 0, created_by: ctx.user.id })
            .select('*')
            .single();
          if (nk) {
            katByNama.set(katNama.toLowerCase(), nk);
            katId = nk.id;
            kategoriDibuat++;
          }
        }
      }

      const existing = (row.id ? prodById.get(String(row.id)) : null) || (sku ? prodBySku.get(sku.toLowerCase()) : null);
      if (existing) {
        const patch: Record<string, unknown> = {};
        if (perbaruiInfo) {
          patch.nama = nama;
          if (katId) patch.kategori_id = katId;
          if (row.satuan_dasar || row.satuan) patch.satuan_dasar = cleanText(row.satuan_dasar || row.satuan, 30).toUpperCase();
          if (row.stok_min !== undefined) patch.stok_min = Math.max(0, roundQty(row.stok_min));
        }
        if (perbaruiHarga) {
          patch.hpp = hpp;
          patch.harga_ritel = ritel;
          patch.harga_grosir = grosir;
          if (row.min_grosir_qty !== undefined) patch.min_grosir_qty = Math.max(1, roundQty(row.min_grosir_qty));
        }
        if (perbaruiStok && row.stok !== undefined) {
          const stBaru = Math.max(0, roundQty(row.stok));
          const oldLok = readStockLocation(existing);
          patch.stok_toko = stBaru;
          patch.stok = roundQty(stBaru + oldLok.stok_gudang);
        }
        if (Object.keys(patch).length > 0) {
          await ctx.db.from('produk').update(patch).eq('tenant_id', ctx.tenant.id).eq('id', existing.id);
          diperbarui++;
        } else {
          dilewati++;
        }
      } else {
        const newId = generateSortableId('prd');
        const finalSku = sku || (await nextDocNumber(ctx.db, ctx.tenant.id, 'SKU', true));
        const finalBarcode = cleanText(row.barcode, 60) || (await nextAutoBarcode(ctx.db, ctx.tenant.id));
        const stAwal = Math.max(0, roundQty(row.stok || 0));
        const { data: ins } = await ctx.db
          .from('produk')
          .insert({
            id: newId,
            tenant_id: ctx.tenant.id,
            sku: finalSku,
            barcode: finalBarcode,
            nama,
            kategori_id: katId,
            satuan_dasar: cleanText(row.satuan_dasar || row.satuan || 'PCS', 30).toUpperCase(),
            hpp,
            harga_ritel: ritel,
            harga_grosir: grosir,
            min_grosir_qty: Math.max(1, roundQty(row.min_grosir_qty || 1)),
            stok: stAwal,
            stok_toko: stAwal,
            stok_gudang: 0,
            stok_min: Math.max(0, roundQty(row.stok_min || 0)),
            punya_varian: false,
            foto_url: cleanText(row.foto_url, 500),
            aktif: row.aktif !== false,
            created_by: ctx.user.id
          })
          .select('*')
          .single();
        if (ins) {
          prodById.set(ins.id, ins);
          prodBySku.set(finalSku.toLowerCase(), ins);
          ditambah++;
        }
      }
    } catch (e) {
      gagal.push({ baris, pesan: e instanceof Error ? e.message : String(e) });
    }
  }

  return {
    pesan: `Import selesai: ${ditambah} ditambah, ${diperbarui} diperbarui, ${gagal.length} gagal.`,
    ditambah,
    diperbarui,
    varian_ditambah: 0,
    varian_diperbarui: 0,
    kategori_dibuat: kategoriDibuat,
    dilewati,
    total_diproses: items.length,
    gagal
  };
}

// ----------------------------------------------------------------------------
// KATALOG PUBLIK (Whitelisted — 0 HPP, 0 Stok Eksak, Wajib Pro)
// ----------------------------------------------------------------------------

export async function handleKatalogPublik(tenant: TenantRow, resolved: ResolvedTenantPlan) {
  if (!resolved.isPro) {
    throw new AppError(
      KODE.PLAN_REQUIRED,
      'Katalog Online Publik hanya aktif untuk toko dengan Paket Bisnis Pro.',
      { required_plan: 'pro' }
    );
  }
  const db = getAdminDb();
  const [pengaturan, { data: kats }, { data: prods }, { data: vars }, { data: sats }] = await Promise.all([
    getPengaturanMap(db, tenant.id),
    db.from('kategori').select('id, nama, parent_id, urutan').eq('tenant_id', tenant.id).eq('deleted', false).order('urutan').order('nama'),
    db.from('produk').select('id, sku, nama, kategori_id, satuan_dasar, harga_ritel, harga_grosir, min_grosir_qty, stok, stok_toko, stok_gudang, stok_min, punya_varian, foto_url, created_at').eq('tenant_id', tenant.id).eq('deleted', false).eq('aktif', true).order('created_at', { ascending: false }),
    db.from('varian').select('id, produk_id, nama_varian, sku, harga_ritel, harga_grosir, stok, stok_toko, stok_gudang, stok_min, foto_url').eq('tenant_id', tenant.id).eq('deleted', false).eq('aktif', true),
    db.from('satuan_konversi').select('produk_id, satuan, faktor, harga_ritel, harga_grosir').eq('tenant_id', tenant.id).eq('deleted', false)
  ]);

  const statusStok = (st: number, mn: number) => (st <= 0 ? 'habis' : mn > 0 && st <= mn ? 'terbatas' : 'tersedia');

  const varMap = new Map<string, Array<Record<string, unknown>>>();
  for (const v of vars || []) {
    const lok = readStockLocation(v);
    const stStatus = statusStok(lok.stok, roundQty(v.stok_min));
    const arr = varMap.get(v.produk_id) || [];
    arr.push({
      id: v.id,
      nama_varian: v.nama_varian,
      sku: v.sku,
      harga_ritel: toIntRp(v.harga_ritel),
      harga_grosir: toIntRp(v.harga_grosir),
      foto_url: String(v.foto_url || ''),
      tersedia: lok.stok > 0,
      stok_status: stStatus
    });
    varMap.set(v.produk_id, arr);
  }

  const satMap = new Map<string, Array<Record<string, unknown>>>();
  for (const s of sats || []) {
    const arr = satMap.get(s.produk_id) || [];
    arr.push({
      satuan: s.satuan,
      faktor: roundQty(s.faktor),
      harga_ritel: toIntRp(s.harga_ritel),
      harga_grosir: toIntRp(s.harga_grosir)
    });
    satMap.set(s.produk_id, arr);
  }

  const produkList = (prods || []).map((pr) => {
    const vList = varMap.get(pr.id) || [];
    const lok = readStockLocation(pr);
    const stStatus = pr.punya_varian && vList.length > 0
      ? (vList.some((v) => v.tersedia) ? 'tersedia' : 'habis')
      : statusStok(lok.stok, roundQty(pr.stok_min));
    return {
      id: pr.id,
      sku: pr.sku,
      nama: pr.nama,
      kategori_id: pr.kategori_id,
      satuan_dasar: pr.satuan_dasar,
      harga_ritel: toIntRp(pr.harga_ritel),
      harga_grosir: toIntRp(pr.harga_grosir),
      min_grosir_qty: roundQty(pr.min_grosir_qty),
      punya_varian: Boolean(pr.punya_varian),
      foto_url: pr.foto_url || '',
      tersedia: stStatus !== 'habis',
      stok_status: stStatus,
      varian: vList,
      satuan_konversi: satMap.get(pr.id) || [],
      created_at: formatWib(pr.created_at)
    };
  });

  return {
    toko: buildTokoInfo(pengaturan, true),
    kategori: kats || [],
    produk: produkList,
    total_produk: produkList.length,
    diperbarui: formatWib()
  };
}
