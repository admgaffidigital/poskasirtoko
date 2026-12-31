/**
 * supabase/functions/api-master/index.ts — Domain Edge Function: Master Data & Katalog
 * Melayani: kategori.*, produk.*, katalog.publik, pelanggan.*, supplier.*
 */

import { AppError, CORS_HEADERS, KODE, cleanText, jsonError, jsonOk, type TenantContext } from '../_shared/db.ts';
import { assertTenantActive, authenticateTenantSession, loadTenantByKode } from '../_shared/auth.ts';
import {
  handleKatalogPublik,
  handleKategoriCreate,
  handleKategoriDelete,
  handleKategoriList,
  handleKategoriUpdate,
  handleProdukCreate,
  handleProdukDelete,
  handleProdukImportMassal,
  handleProdukList,
  handleProdukUpdate,
  handleProdukUploadFoto
} from '../api/handlers/katalog_produk.ts';
import {
  handlePelangganCreate,
  handlePelangganDelete,
  handlePelangganDetail,
  handlePelangganList,
  handlePelangganUpdate,
  handleSupplierCreate,
  handleSupplierDelete,
  handleSupplierList,
  handleSupplierUpdate
} from '../api/handlers/mitra.ts';

const HANDLERS: Record<string, (ctx: TenantContext) => Promise<unknown>> = {
  'kategori.list': handleKategoriList,
  'kategori.create': handleKategoriCreate,
  'kategori.update': handleKategoriUpdate,
  'kategori.delete': handleKategoriDelete,
  'produk.list': handleProdukList,
  'produk.create': handleProdukCreate,
  'produk.update': handleProdukUpdate,
  'produk.delete': handleProdukDelete,
  'produk.uploadFoto': handleProdukUploadFoto,
  'produk.importMassal': handleProdukImportMassal,
  'pelanggan.list': handlePelangganList,
  'pelanggan.detail': handlePelangganDetail,
  'pelanggan.create': handlePelangganCreate,
  'pelanggan.update': handlePelangganUpdate,
  'pelanggan.delete': handlePelangganDelete,
  'supplier.list': handleSupplierList,
  'supplier.create': handleSupplierCreate,
  'supplier.update': handleSupplierUpdate,
  'supplier.delete': handleSupplierDelete
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  try {
    const body = (await req.json()) as { action?: string; token?: string; tenant_kode?: string; payload?: Record<string, unknown> };
    const action = cleanText(body.action, 80);
    const token = cleanText(body.token, 200);
    const tenantKode = cleanText(body.tenant_kode, 40).toUpperCase();
    const payload = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<string, unknown>;

    if (!action) throw new AppError(KODE.VALIDATION, 'Parameter action wajib diisi.');
    if (action === 'sistem.ping') return jsonOk({ warm: true, fn: 'api-master', ts: Date.now() });

    if (action === 'katalog.publik') {
      const { tenant, resolved } = await loadTenantByKode(cleanText(payload.kode_toko || tenantKode, 40));
      assertTenantActive(tenant);
      return jsonOk(await handleKatalogPublik(tenant, resolved));
    }

    const handler = HANDLERS[action];
    if (!handler) throw new AppError(KODE.NOT_FOUND, `Aksi tidak dikenal pada api-master: ${action}`);

    const ctx = await authenticateTenantSession(token, action, payload);
    return jsonOk(await handler(ctx));
  } catch (err) {
    if (err instanceof AppError) return jsonError(err.code, err.message, err.detail);
    console.error('[GAFFI-API-MASTER-ERROR]', err);
    return jsonError(KODE.SERVER, err instanceof Error ? err.message : 'Terjadi kesalahan pada server.');
  }
});
