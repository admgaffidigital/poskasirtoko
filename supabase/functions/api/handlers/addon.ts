/**
 * supabase/functions/api/handlers/addon.ts
 * Handler Katalog & Pesanan Add-On Perlengkapan Kasir (Publik, Member POS, & Super Admin)
 */

import {
  AppError,
  KODE,
  cleanText,
  getAdminDb,
  requireText,
  type TenantContext
} from '../../_shared/db.ts';
import { generateSortableId } from '../../_shared/crypto.ts';

const STORAGE_BUCKET = 'product-photos';
const VALID_STATUS_STOK = new Set(['tersedia', 'preorder', 'habis']);
const VALID_ORDER_STATUS = new Set(['menunggu_bayar', 'diproses', 'dikirim', 'selesai', 'batal']);

function sanitizeMoney(v: unknown): number {
  const n = Math.round(Number(v) || 0);
  return n < 0 ? 0 : n;
}

function generateOrderNumber(): string {
  const d = new Date();
  const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
  const rnd = Math.floor(1000 + Math.random() * 9000);
  return `ADD-${ym}-${rnd}`;
}

function extractAddonStoragePath(url: string): string | null {
  const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
  const idx = String(url || '').indexOf(marker);
  if (idx < 0) return null;
  const relPath = decodeURIComponent(url.slice(idx + marker.length).split('?')[0]);
  return relPath.startsWith('addons/') ? relPath : null;
}

async function deleteAddonPhotoIfUnused(oldUrl: string, excludeId = '') {
  const relPath = extractAddonStoragePath(oldUrl);
  if (!relPath) return;
  try {
    const db = getAdminDb();
    let q = db.from('addon_products').select('id').eq('foto_url', oldUrl).limit(1);
    if (excludeId) q = q.neq('id', excludeId);
    const { data } = await q;
    if (data && data.length > 0) return;
    await db.storage.from(STORAGE_BUCKET).remove([relPath]);
  } catch (err) {
    console.warn('[ADDON-STORAGE-CLEANUP]', err);
  }
}

async function buildValidatedOrderItems(
  rawItems: unknown,
  useProPrice: boolean
): Promise<{ items: Array<Record<string, unknown>>; totalRp: number }> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new AppError(KODE.VALIDATION, 'Pilih minimal 1 produk perlengkapan untuk dipesan.');
  }
  if (rawItems.length > 30) {
    throw new AppError(KODE.VALIDATION, 'Maksimal 30 jenis barang per pesanan.');
  }

  const reqList: Array<{ addon_id: string; qty: number }> = [];
  for (const row of rawItems) {
    const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
    const addonId = cleanText(r.addon_id || r.id, 80);
    const qty = Math.floor(Number(r.qty) || 0);
    if (!addonId || qty <= 0 || qty > 999) {
      throw new AppError(KODE.VALIDATION, 'Data item pesanan atau jumlah tidak valid.');
    }
    const existing = reqList.find((x) => x.addon_id === addonId);
    if (existing) existing.qty = Math.min(999, existing.qty + qty);
    else reqList.push({ addon_id: addonId, qty });
  }

  const ids = reqList.map((x) => x.addon_id);
  const db = getAdminDb();
  const { data: prodRows, error } = await db
    .from('addon_products')
    .select('id, kode, nama, kategori, satuan, harga_rp, harga_pro_rp, status_stok, aktif')
    .in('id', ids)
    .eq('aktif', true);

  if (error) throw new AppError(KODE.SERVER, error.message);

  const mapById = new Map((prodRows || []).map((p) => [p.id, p]));
  const items: Array<Record<string, unknown>> = [];
  let totalRp = 0;

  for (const reqItem of reqList) {
    const p = mapById.get(reqItem.addon_id);
    if (!p) {
      throw new AppError(KODE.NOT_FOUND, 'Salah satu produk Add-On sudah tidak tersedia.');
    }
    if (p.status_stok === 'habis') {
      throw new AppError(KODE.VALIDATION, `Produk "${p.nama}" saat ini sedang habis stok.`);
    }
    const hasProPrice = useProPrice && Number(p.harga_pro_rp) > 0 && Number(p.harga_pro_rp) < Number(p.harga_rp);
    const hargaSatuan = hasProPrice ? Number(p.harga_pro_rp) : Number(p.harga_rp);
    const subtotal = hargaSatuan * reqItem.qty;
    totalRp += subtotal;
    items.push({
      addon_id: p.id,
      kode: p.kode,
      nama: p.nama,
      kategori: p.kategori,
      satuan: p.satuan,
      harga_rp: hargaSatuan,
      harga_reguler_rp: Number(p.harga_rp),
      diskon_pro: hasProPrice,
      qty: reqItem.qty,
      subtotal_rp: subtotal
    });
  }

  return { items, totalRp };
}

/* ============================================================================
   1. PUBLIK (LANDING PAGE — TANPA LOGIN)
   ============================================================================ */

export async function handleAddonPublikList() {
  const db = getAdminDb();
  const { data, error } = await db
    .from('addon_products')
    .select('id, kode, nama, kategori, deskripsi, spesifikasi, satuan, harga_rp, harga_coret_rp, harga_pro_rp, foto_url, status_stok, stok_qty, badge, urutan')
    .eq('aktif', true)
    .eq('tampil_landing', true)
    .order('urutan', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) throw new AppError(KODE.SERVER, error.message);
  return { items: data || [] };
}

export async function handleAddonPesanPublik(payload: Record<string, unknown>) {
  const namaPemesan = requireText(payload.nama_pemesan || payload.nama, 'Nama Pemesan', 2, 100);
  const noWa = requireText(payload.no_wa || payload.hp, 'Nomor WhatsApp', 8, 30);
  const namaToko = cleanText(payload.nama_toko, 120);
  const kodeToko = cleanText(payload.kode_toko, 40).toUpperCase();
  const alamatKirim = requireText(payload.alamat_kirim || payload.alamat, 'Alamat Pengiriman', 5, 400);
  const catatanPemesan = cleanText(payload.catatan_pemesan || payload.catatan, 400);
  const metodeBayar = cleanText(payload.metode_bayar, 60) || 'Transfer Bank';

  const { items, totalRp } = await buildValidatedOrderItems(payload.items, false);

  const db = getAdminDb();
  const id = generateSortableId('aor');
  const noPesanan = generateOrderNumber();

  const { data, error } = await db
    .from('addon_orders')
    .insert({
      id,
      no_pesanan: noPesanan,
      tenant_id: null,
      kode_toko: kodeToko,
      nama_toko: namaToko,
      nama_pemesan: namaPemesan,
      no_wa: noWa,
      alamat_kirim: alamatKirim,
      sumber: 'landing',
      items,
      total_rp: totalRp,
      metode_bayar: metodeBayar,
      status: 'menunggu_bayar',
      catatan_pemesan: catatanPemesan
    })
    .select('*')
    .single();

  if (error) throw new AppError(KODE.SERVER, error.message);
  return { pesan: `Pesanan ${noPesanan} berhasil dibuat.`, order: data };
}

/* ============================================================================
   2. MEMBER APLIKASI POS (BASIC & BISNIS PRO)
   ============================================================================ */

export async function handleAddonMemberList(ctx: TenantContext) {
  const { data, error } = await ctx.db
    .from('addon_products')
    .select('id, kode, nama, kategori, deskripsi, spesifikasi, satuan, harga_rp, harga_coret_rp, harga_pro_rp, foto_url, status_stok, stok_qty, badge, urutan')
    .eq('aktif', true)
    .order('urutan', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) throw new AppError(KODE.SERVER, error.message);
  return {
    items: data || [],
    is_pro: ctx.resolved.isPro,
    tenant: {
      kode_toko: ctx.tenant.kode_toko,
      nama_toko: ctx.tenant.nama_toko,
      pemilik_nama: ctx.tenant.pemilik_nama,
      pemilik_hp: ctx.tenant.pemilik_hp,
      alamat: ctx.tenant.alamat
    }
  };
}

export async function handleAddonMemberPesan(ctx: TenantContext) {
  const p = ctx.payload;
  const namaPemesan = requireText(p.nama_pemesan || ctx.user.nama || ctx.tenant.pemilik_nama, 'Nama Pemesan', 2, 100);
  const noWa = requireText(p.no_wa || ctx.tenant.pemilik_hp, 'Nomor WhatsApp', 8, 30);
  const alamatKirim = requireText(p.alamat_kirim || ctx.tenant.alamat, 'Alamat Pengiriman', 5, 400);
  const catatanPemesan = cleanText(p.catatan_pemesan || p.catatan, 400);
  const metodeBayar = cleanText(p.metode_bayar, 60) || 'Transfer Bank';

  const { items, totalRp } = await buildValidatedOrderItems(p.items, ctx.resolved.isPro);

  const id = generateSortableId('aor');
  const noPesanan = generateOrderNumber();

  const { data, error } = await ctx.db
    .from('addon_orders')
    .insert({
      id,
      no_pesanan: noPesanan,
      tenant_id: ctx.tenant.id,
      kode_toko: ctx.tenant.kode_toko,
      nama_toko: ctx.tenant.nama_toko,
      nama_pemesan: namaPemesan,
      no_wa: noWa,
      alamat_kirim: alamatKirim,
      sumber: 'aplikasi',
      items,
      total_rp: totalRp,
      metode_bayar: metodeBayar,
      status: 'menunggu_bayar',
      catatan_pemesan: catatanPemesan
    })
    .select('*')
    .single();

  if (error) throw new AppError(KODE.SERVER, error.message);
  return { pesan: `Pesanan ${noPesanan} berhasil dikirim ke tim GAFFI POS.`, order: data };
}

export async function handleAddonMemberRiwayat(ctx: TenantContext) {
  const { data, error } = await ctx.db
    .from('addon_orders')
    .select('*')
    .eq('tenant_id', ctx.tenant.id)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw new AppError(KODE.SERVER, error.message);
  return { items: data || [] };
}

/* ============================================================================
   3. SUPER ADMIN DEVELOPER (CRUD KATALOG & MANAJEMEN PESANAN)
   ============================================================================ */

export async function handleSuperAdminAddonList() {
  const db = getAdminDb();
  const [prodRes, ordRes] = await Promise.all([
    db.from('addon_products').select('*').order('urutan', { ascending: true }).order('created_at', { ascending: false }),
    db.from('addon_orders').select('id, status, total_rp')
  ]);

  if (prodRes.error) throw new AppError(KODE.SERVER, prodRes.error.message);
  const products = prodRes.data || [];
  const orders = ordRes.data || [];

  const ringkasan = {
    total_produk: products.length,
    produk_aktif: products.filter((x) => x.aktif).length,
    produk_landing: products.filter((x) => x.aktif && x.tampil_landing).length,
    total_pesanan: orders.length,
    pesanan_menunggu: orders.filter((x) => x.status === 'menunggu_bayar').length,
    pesanan_diproses: orders.filter((x) => x.status === 'diproses' || x.status === 'dikirim').length,
    omzet_selesai_rp: orders
      .filter((x) => x.status === 'selesai' || x.status === 'dikirim' || x.status === 'diproses')
      .reduce((acc, x) => acc + (Number(x.total_rp) || 0), 0)
  };

  return { items: products, ringkasan };
}

export async function handleSuperAdminAddonSave(payload: Record<string, unknown>) {
  const idInput = cleanText(payload.id, 80);
  const nama = requireText(payload.nama, 'Nama Produk Add-On', 2, 160);
  const kategori = cleanText(payload.kategori, 60) || 'Printer Thermal';
  const deskripsi = cleanText(payload.deskripsi, 1000);
  const spesifikasi = cleanText(payload.spesifikasi, 500);
  const satuan = cleanText(payload.satuan, 30) || 'Unit';
  const hargaRp = sanitizeMoney(payload.harga_rp);
  const hargaCoretRp = sanitizeMoney(payload.harga_coret_rp);
  const hargaProRp = sanitizeMoney(payload.harga_pro_rp);
  const fotoUrl = cleanText(payload.foto_url, 600);
  const statusStokRaw = cleanText(payload.status_stok, 20).toLowerCase();
  const statusStok = VALID_STATUS_STOK.has(statusStokRaw) ? statusStokRaw : 'tersedia';
  const stokQty = Math.max(0, Math.floor(Number(payload.stok_qty) || 0));
  const badge = cleanText(payload.badge, 40);
  const tampilLanding = payload.tampil_landing === undefined ? true : Boolean(payload.tampil_landing);
  const urutan = Math.max(0, Math.min(9999, Math.floor(Number(payload.urutan) || 100)));
  const aktif = payload.aktif === undefined ? true : Boolean(payload.aktif);

  if (hargaRp <= 0) throw new AppError(KODE.VALIDATION, 'Harga jual produk Add-On harus lebih dari Rp 0.');

  const db = getAdminDb();
  const nowIso = new Date().toISOString();

  if (idInput) {
    const { data: existing } = await db.from('addon_products').select('id, kode, foto_url').eq('id', idInput).maybeSingle();
    if (!existing) throw new AppError(KODE.NOT_FOUND, 'Produk Add-On tidak ditemukan.');

    const kode = cleanText(payload.kode, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, '') || existing.kode;
    const { data, error } = await db
      .from('addon_products')
      .update({
        kode,
        nama,
        kategori,
        deskripsi,
        spesifikasi,
        satuan,
        harga_rp: hargaRp,
        harga_coret_rp: hargaCoretRp,
        harga_pro_rp: hargaProRp,
        foto_url: fotoUrl,
        status_stok: statusStok,
        stok_qty: stokQty,
        badge,
        tampil_landing: tampilLanding,
        urutan,
        aktif,
        updated_at: nowIso
      })
      .eq('id', idInput)
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') throw new AppError(KODE.CONFLICT, `Kode produk "${kode}" sudah digunakan.`);
      throw new AppError(KODE.SERVER, error.message);
    }

    if (existing.foto_url && existing.foto_url !== fotoUrl) {
      await deleteAddonPhotoIfUnused(existing.foto_url, idInput);
    }

    return { pesan: `Produk Add-On "${nama}" berhasil diperbarui.`, item: data };
  }

  const newId = generateSortableId('add');
  const autoKode = `ADD-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const kode = cleanText(payload.kode, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, '') || autoKode;

  const { data, error } = await db
    .from('addon_products')
    .insert({
      id: newId,
      kode,
      nama,
      kategori,
      deskripsi,
      spesifikasi,
      satuan,
      harga_rp: hargaRp,
      harga_coret_rp: hargaCoretRp,
      harga_pro_rp: hargaProRp,
      foto_url: fotoUrl,
      status_stok: statusStok,
      stok_qty: stokQty,
      badge,
      tampil_landing: tampilLanding,
      urutan,
      aktif,
      created_at: nowIso,
      updated_at: nowIso
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') throw new AppError(KODE.CONFLICT, `Kode produk "${kode}" sudah digunakan.`);
    throw new AppError(KODE.SERVER, error.message);
  }

  return { pesan: `Produk Add-On "${nama}" berhasil ditambahkan.`, item: data };
}

export async function handleSuperAdminAddonUploadFoto(payload: Record<string, unknown>) {
  const base64Raw = requireText(payload.base64, 'Data Foto', 20, 4_000_000);
  const mimeRaw = cleanText(payload.mimeType || payload.mime_type, 60).toLowerCase();
  const mime = mimeRaw === 'image/webp' || mimeRaw === 'image/png' ? mimeRaw : 'image/jpeg';
  const ext = mime === 'image/webp' ? 'webp' : mime === 'image/png' ? 'png' : 'jpg';
  const namaBase = cleanText(payload.nama, 60).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'addon';
  const oldUrl = cleanText(payload.old_url, 600);

  const cleanB64 = base64Raw.includes(',') ? base64Raw.split(',')[1] : base64Raw;
  const binaryStr = atob(cleanB64);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
  if (bytes.byteLength > 2 * 1024 * 1024) {
    throw new AppError(KODE.VALIDATION, 'Ukuran foto terlalu besar (maksimal 2 MB).');
  }

  const filePath = `addons/${generateSortableId('img')}_${namaBase}.${ext}`;
  const db = getAdminDb();
  const { error } = await db.storage.from(STORAGE_BUCKET).upload(filePath, bytes, {
    contentType: mime,
    cacheControl: '31536000',
    upsert: true
  });
  if (error) throw new AppError(KODE.SERVER, `Gagal upload foto Add-On: ${error.message}`);

  const { data: pub } = db.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
  if (oldUrl && oldUrl !== pub.publicUrl) {
    await deleteAddonPhotoIfUnused(oldUrl);
  }
  return { url: pub.publicUrl, path: filePath };
}

export async function handleSuperAdminAddonDelete(payload: Record<string, unknown>) {
  const id = requireText(payload.id, 'ID Produk Add-On', 3, 80);
  const db = getAdminDb();
  const { data: existing } = await db.from('addon_products').select('id, nama, foto_url').eq('id', id).maybeSingle();
  if (!existing) throw new AppError(KODE.NOT_FOUND, 'Produk Add-On tidak ditemukan.');

  const { error } = await db.from('addon_products').delete().eq('id', id);
  if (error) throw new AppError(KODE.SERVER, error.message);

  if (existing.foto_url) {
    await deleteAddonPhotoIfUnused(existing.foto_url, id);
  }
  return { pesan: `Produk Add-On "${existing.nama}" telah dihapus.` };
}

export async function handleSuperAdminAddonOrders(payload: Record<string, unknown>) {
  const statusFilter = cleanText(payload.status, 30).toLowerCase();
  const q = cleanText(payload.q, 80).toLowerCase();

  const db = getAdminDb();
  let query = db.from('addon_orders').select('*').order('created_at', { ascending: false }).limit(250);
  if (statusFilter && statusFilter !== 'semua' && VALID_ORDER_STATUS.has(statusFilter)) {
    query = query.eq('status', statusFilter);
  }
  const { data, error } = await query;
  if (error) throw new AppError(KODE.SERVER, error.message);

  let items = data || [];
  if (q) {
    items = items.filter((o) =>
      String(o.no_pesanan || '').toLowerCase().includes(q) ||
      String(o.kode_toko || '').toLowerCase().includes(q) ||
      String(o.nama_toko || '').toLowerCase().includes(q) ||
      String(o.nama_pemesan || '').toLowerCase().includes(q) ||
      String(o.no_wa || '').toLowerCase().includes(q) ||
      String(o.no_resi || '').toLowerCase().includes(q)
    );
  }
  return { items };
}

export async function handleSuperAdminAddonUpdateOrder(payload: Record<string, unknown>) {
  const id = requireText(payload.id, 'ID Pesanan', 3, 80);
  const statusRaw = requireText(payload.status, 'Status Pesanan', 3, 30).toLowerCase();
  if (!VALID_ORDER_STATUS.has(statusRaw)) {
    throw new AppError(KODE.VALIDATION, 'Status pesanan tidak valid.');
  }
  const ekspedisi = cleanText(payload.ekspedisi, 80);
  const noResi = cleanText(payload.no_resi, 100);
  const catatanAdmin = cleanText(payload.catatan_admin, 400);

  const db = getAdminDb();
  const { data, error } = await db
    .from('addon_orders')
    .update({
      status: statusRaw,
      ekspedisi,
      no_resi: noResi,
      catatan_admin: catatanAdmin,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw new AppError(KODE.SERVER, error.message);
  return { pesan: `Status pesanan ${data.no_pesanan} diperbarui ke "${statusRaw}".`, order: data };
}
