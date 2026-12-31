/**
 * supabase/functions/api/handlers/landing.ts
 * Handler CMS Landing Page, Panduan Mockup HP & Showcase Pelanggan (Publik & Super Admin)
 */

import {
  AppError,
  KODE,
  cleanText,
  getAdminDb,
  requireText
} from '../../_shared/db.ts';
import { generateSortableId } from '../../_shared/crypto.ts';

const STORAGE_BUCKET = 'product-photos';

function extractLandingStoragePath(url: string): string | null {
  const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
  const idx = String(url || '').indexOf(marker);
  if (idx < 0) return null;
  const relPath = decodeURIComponent(url.slice(idx + marker.length).split('?')[0]);
  return relPath.startsWith('landing/') ? relPath : null;
}

async function deleteLandingPhotoIfUnused(oldUrl: string, tableName: 'landing_guides' | 'landing_customers', excludeId = '') {
  const relPath = extractLandingStoragePath(oldUrl);
  if (!relPath) return;
  try {
    const db = getAdminDb();
    let q = db.from(tableName).select('id').eq('foto_url', oldUrl).limit(1);
    if (excludeId) q = q.neq('id', excludeId);
    const { data } = await q;
    if (data && data.length > 0) return;
    await db.storage.from(STORAGE_BUCKET).remove([relPath]);
  } catch (err) {
    console.warn('[LANDING-STORAGE-CLEANUP]', err);
  }
}

/* ============================================================================
   1. PUBLIK (1-SHOT BUNDLE UNTUK BERANDA LANDING PAGE — 0 LOGIN, SUPER CEPAT)
   ============================================================================ */

export async function handleLandingPublikData() {
  const db = getAdminDb();
  const [cfgRes, guideRes, custRes, addonRes, countRes] = await Promise.all([
    db.from('landing_config').select('*').eq('id', 'default').maybeSingle(),
    db.from('landing_guides').select('*').eq('aktif', true).order('urutan', { ascending: true }).order('created_at', { ascending: true }),
    db.from('landing_customers').select('*').eq('aktif', true).order('urutan', { ascending: true }).order('created_at', { ascending: true }),
    db.from('addon_products')
      .select('id, kode, nama, kategori, deskripsi, spesifikasi, satuan, harga_rp, harga_coret_rp, harga_pro_rp, foto_url, status_stok, stok_qty, badge, urutan')
      .eq('aktif', true)
      .eq('tampil_landing', true)
      .order('urutan', { ascending: true })
      .order('created_at', { ascending: false }),
    db.from('tenants').select('id', { count: 'exact', head: true }).eq('status', 'aktif')
  ]);

  if (cfgRes.error) throw new AppError(KODE.SERVER, cfgRes.error.message);

  return {
    config: cfgRes.data || null,
    guides: guideRes.data || [],
    customers: custRes.data || [],
    addons: addonRes.data || [],
    stats: {
      toko_aktif_count: countRes.count || 0
    }
  };
}

/* ============================================================================
   2. SUPER ADMIN CMS (KELOLA KONFIG, PANDUAN MOCKUP HP, PELANGGAN & UPLOAD FOTO)
   ============================================================================ */

export async function handleSuperAdminLandingGet() {
  const db = getAdminDb();
  const [cfgRes, guideRes, custRes] = await Promise.all([
    db.from('landing_config').select('*').eq('id', 'default').maybeSingle(),
    db.from('landing_guides').select('*').order('urutan', { ascending: true }).order('created_at', { ascending: true }),
    db.from('landing_customers').select('*').order('urutan', { ascending: true }).order('created_at', { ascending: true })
  ]);

  if (cfgRes.error) throw new AppError(KODE.SERVER, cfgRes.error.message);
  return {
    config: cfgRes.data || null,
    guides: guideRes.data || [],
    customers: custRes.data || []
  };
}

export async function handleSuperAdminLandingSaveConfig(payload: Record<string, unknown>) {
  const db = getAdminDb();
  const { data: existing } = await db.from('landing_config').select('*').eq('id', 'default').maybeSingle();

  const sectionsRaw = (payload.sections && typeof payload.sections === 'object')
    ? payload.sections as Record<string, unknown>
    : ((existing?.sections && typeof existing.sections === 'object') ? existing.sections as Record<string, unknown> : {});

  const sections = {
    demo: sectionsRaw.demo !== false,
    panduan: sectionsRaw.panduan !== false,
    pelanggan: sectionsRaw.pelanggan !== false,
    addon: sectionsRaw.addon !== false,
    banding: sectionsRaw.banding !== false,
    fitur: sectionsRaw.fitur !== false,
    langkah: sectionsRaw.langkah !== false,
    harga: sectionsRaw.harga !== false,
    founder: sectionsRaw.founder !== false,
    faq: sectionsRaw.faq !== false
  };

  let faqs = Array.isArray(existing?.faqs) ? existing.faqs : [];
  if (Array.isArray(payload.faqs)) {
    faqs = payload.faqs
      .slice(0, 30)
      .map((f: unknown) => {
        const obj = (f && typeof f === 'object' ? f : {}) as Record<string, unknown>;
        return {
          tanya: cleanText(obj.tanya, 300),
          jawab: cleanText(obj.jawab, 1500)
        };
      })
      .filter((f) => f.tanya && f.jawab);
  }

  const row = {
    id: 'default',
    hero_badge: cleanText(payload.hero_badge ?? existing?.hero_badge, 240),
    hero_title: requireText(payload.hero_title ?? existing?.hero_title ?? 'GAFFI POS Digital', 'Judul Hero', 3, 240),
    hero_lead: cleanText(payload.hero_lead ?? existing?.hero_lead, 1200),
    wa_admin: cleanText(payload.wa_admin ?? existing?.wa_admin ?? '6285733242474', 30).replace(/\D/g, '') || '6285733242474',
    demo_kode: cleanText(payload.demo_kode ?? existing?.demo_kode ?? 'TB-AKUNDEMO', 40).toUpperCase(),
    demo_nama_toko: cleanText(payload.demo_nama_toko ?? existing?.demo_nama_toko ?? 'TB. DEMO POS KASIR', 120),
    demo_username: cleanText(payload.demo_username ?? existing?.demo_username ?? 'demo', 40),
    demo_pin: cleanText(payload.demo_pin ?? existing?.demo_pin ?? '123456', 12),
    founder_nama: cleanText(payload.founder_nama ?? existing?.founder_nama ?? 'Novan Restu Utomo', 120),
    founder_toko: cleanText(payload.founder_toko ?? existing?.founder_toko ?? 'TB. PUTRI UTAMA TEKNIK', 120),
    founder_alamat: cleanText(payload.founder_alamat ?? existing?.founder_alamat, 300),
    founder_pesan: cleanText(payload.founder_pesan ?? existing?.founder_pesan, 1500),
    cta_badge: cleanText(payload.cta_badge ?? existing?.cta_badge, 120),
    cta_title: cleanText(payload.cta_title ?? existing?.cta_title, 240),
    cta_desc: cleanText(payload.cta_desc ?? existing?.cta_desc, 800),
    sections,
    faqs,
    updated_at: new Date().toISOString()
  };

  const { data, error } = await db
    .from('landing_config')
    .upsert(row, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) throw new AppError(KODE.SERVER, error.message);
  return { pesan: 'Pengaturan konten Landing Page berhasil disimpan.', config: data };
}

export async function handleSuperAdminLandingSaveGuide(payload: Record<string, unknown>) {
  const idInput = cleanText(payload.id, 80);
  const kategori = cleanText(payload.kategori, 80) || 'Panduan Dasar';
  const judul = requireText(payload.judul, 'Judul Panduan', 3, 180);
  const ringkasan = cleanText(payload.ringkasan, 600);
  const tips = cleanText(payload.tips, 500);
  const fotoUrl = cleanText(payload.foto_url, 600);
  const urutan = Math.max(0, Math.min(9999, Math.floor(Number(payload.urutan) || 50)));
  const aktif = payload.aktif === undefined ? true : Boolean(payload.aktif);

  let langkah: string[] = [];
  if (Array.isArray(payload.langkah)) {
    langkah = payload.langkah.map((x) => cleanText(x, 400)).filter(Boolean).slice(0, 15);
  } else if (typeof payload.langkah === 'string') {
    langkah = payload.langkah.split(/\r?\n/).map((x) => cleanText(x, 400)).filter(Boolean).slice(0, 15);
  }

  const db = getAdminDb();
  const nowIso = new Date().toISOString();

  if (idInput) {
    const { data: existing } = await db.from('landing_guides').select('id, foto_url').eq('id', idInput).maybeSingle();
    if (!existing) throw new AppError(KODE.NOT_FOUND, 'Item panduan tidak ditemukan.');

    const { data, error } = await db
      .from('landing_guides')
      .update({ kategori, judul, ringkasan, langkah, tips, foto_url: fotoUrl, urutan, aktif, updated_at: nowIso })
      .eq('id', idInput)
      .select('*')
      .single();

    if (error) throw new AppError(KODE.SERVER, error.message);
    if (existing.foto_url && existing.foto_url !== fotoUrl) {
      await deleteLandingPhotoIfUnused(existing.foto_url, 'landing_guides', idInput);
    }
    return { pesan: `Panduan "${judul}" berhasil diperbarui.`, item: data };
  }

  const newId = generateSortableId('gd');
  const { data, error } = await db
    .from('landing_guides')
    .insert({ id: newId, kategori, judul, ringkasan, langkah, tips, foto_url: fotoUrl, urutan, aktif, created_at: nowIso, updated_at: nowIso })
    .select('*')
    .single();

  if (error) throw new AppError(KODE.SERVER, error.message);
  return { pesan: `Panduan "${judul}" berhasil ditambahkan.`, item: data };
}

export async function handleSuperAdminLandingDeleteGuide(payload: Record<string, unknown>) {
  const id = requireText(payload.id, 'ID Panduan', 3, 80);
  const db = getAdminDb();
  const { data: existing } = await db.from('landing_guides').select('id, judul, foto_url').eq('id', id).maybeSingle();
  if (!existing) throw new AppError(KODE.NOT_FOUND, 'Panduan tidak ditemukan.');

  const { error } = await db.from('landing_guides').delete().eq('id', id);
  if (error) throw new AppError(KODE.SERVER, error.message);
  if (existing.foto_url) await deleteLandingPhotoIfUnused(existing.foto_url, 'landing_guides', id);
  return { pesan: `Panduan "${existing.judul}" telah dihapus.` };
}

export async function handleSuperAdminLandingSaveCustomer(payload: Record<string, unknown>) {
  const idInput = cleanText(payload.id, 80);
  const namaToko = requireText(payload.nama_toko, 'Nama Toko Pelanggan', 2, 140);
  const kota = cleanText(payload.kota, 120);
  const bidang = cleanText(payload.bidang, 120) || 'Toko Bangunan & Material';
  const namaPemilik = cleanText(payload.nama_pemilik, 100);
  const testimoni = cleanText(payload.testimoni, 800);
  const rating = Math.max(1, Math.min(5, Math.round(Number(payload.rating) || 5)));
  const fotoUrl = cleanText(payload.foto_url, 600);
  const kodeToko = cleanText(payload.kode_toko, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const badge = cleanText(payload.badge, 50) || 'Pengguna Aktif';
  const urutan = Math.max(0, Math.min(9999, Math.floor(Number(payload.urutan) || 50)));
  const aktif = payload.aktif === undefined ? true : Boolean(payload.aktif);

  const db = getAdminDb();
  const nowIso = new Date().toISOString();

  if (idInput) {
    const { data: existing } = await db.from('landing_customers').select('id, foto_url').eq('id', idInput).maybeSingle();
    if (!existing) throw new AppError(KODE.NOT_FOUND, 'Data toko pelanggan tidak ditemukan.');

    const { data, error } = await db
      .from('landing_customers')
      .update({
        nama_toko: namaToko,
        kota,
        bidang,
        nama_pemilik: namaPemilik,
        testimoni,
        rating,
        foto_url: fotoUrl,
        kode_toko: kodeToko,
        badge,
        urutan,
        aktif,
        updated_at: nowIso
      })
      .eq('id', idInput)
      .select('*')
      .single();

    if (error) throw new AppError(KODE.SERVER, error.message);
    if (existing.foto_url && existing.foto_url !== fotoUrl) {
      await deleteLandingPhotoIfUnused(existing.foto_url, 'landing_customers', idInput);
    }
    return { pesan: `Showcase "${namaToko}" berhasil diperbarui.`, item: data };
  }

  const newId = generateSortableId('cst');
  const { data, error } = await db
    .from('landing_customers')
    .insert({
      id: newId,
      nama_toko: namaToko,
      kota,
      bidang,
      nama_pemilik: namaPemilik,
      testimoni,
      rating,
      foto_url: fotoUrl,
      kode_toko: kodeToko,
      badge,
      urutan,
      aktif,
      created_at: nowIso,
      updated_at: nowIso
    })
    .select('*')
    .single();

  if (error) throw new AppError(KODE.SERVER, error.message);
  return { pesan: `Showcase "${namaToko}" berhasil ditambahkan.`, item: data };
}

export async function handleSuperAdminLandingDeleteCustomer(payload: Record<string, unknown>) {
  const id = requireText(payload.id, 'ID Showcase Pelanggan', 3, 80);
  const db = getAdminDb();
  const { data: existing } = await db.from('landing_customers').select('id, nama_toko, foto_url').eq('id', id).maybeSingle();
  if (!existing) throw new AppError(KODE.NOT_FOUND, 'Data toko pelanggan tidak ditemukan.');

  const { error } = await db.from('landing_customers').delete().eq('id', id);
  if (error) throw new AppError(KODE.SERVER, error.message);
  if (existing.foto_url) await deleteLandingPhotoIfUnused(existing.foto_url, 'landing_customers', id);
  return { pesan: `Showcase "${existing.nama_toko}" telah dihapus.` };
}

export async function handleSuperAdminLandingUploadFoto(payload: Record<string, unknown>) {
  const base64Raw = requireText(payload.base64, 'Data Foto', 20, 4_500_000);
  const mimeRaw = cleanText(payload.mimeType || payload.mime_type, 60).toLowerCase();
  const mime = mimeRaw === 'image/webp' || mimeRaw === 'image/png' ? mimeRaw : 'image/jpeg';
  const ext = mime === 'image/webp' ? 'webp' : mime === 'image/png' ? 'png' : 'jpg';
  const tipe = cleanText(payload.tipe, 20) === 'customer' ? 'customers' : 'guides';
  const namaBase = cleanText(payload.nama, 60).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'img';
  const oldUrl = cleanText(payload.old_url, 600);

  const cleanB64 = base64Raw.includes(',') ? base64Raw.split(',')[1] : base64Raw;
  const binaryStr = atob(cleanB64);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
  if (bytes.byteLength > 2.5 * 1024 * 1024) {
    throw new AppError(KODE.VALIDATION, 'Ukuran gambar terlalu besar (maksimal 2.5 MB).');
  }

  const filePath = `landing/${tipe}/${generateSortableId('lnd')}_${namaBase}.${ext}`;
  const db = getAdminDb();
  const { error } = await db.storage.from(STORAGE_BUCKET).upload(filePath, bytes, {
    contentType: mime,
    cacheControl: '31536000',
    upsert: true
  });
  if (error) throw new AppError(KODE.SERVER, `Gagal upload gambar Landing Page: ${error.message}`);

  const { data: pub } = db.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
  if (oldUrl && oldUrl !== pub.publicUrl) {
    await deleteLandingPhotoIfUnused(oldUrl, tipe === 'customers' ? 'landing_customers' : 'landing_guides');
  }
  return { url: pub.publicUrl, path: filePath };
}
