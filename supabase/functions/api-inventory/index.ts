/**
 * supabase/functions/api-inventory/index.ts — Domain Edge Function:
 * Pembelian, Gudang & Mutasi, Barang Rusak, Kartu Stok, & Opname
 */

import { AppError, CORS_HEADERS, KODE, cleanText, jsonError, jsonOk, type TenantContext } from '../_shared/db.ts';
import { authenticateTenantSession } from '../_shared/auth.ts';
import {
  handleGudangRingkasan, handleGudangTransfer, handleGudangTransferList, handleGudangTransferVoid,
  handleKartuStokBersihkanSampah, handleKartuStokDelete, handleKartuStokList,
  handleOpnameApprove, handleOpnameCreate, handleOpnameList,
  handlePembelianCreate, handlePembelianDetail, handlePembelianList,
  handleRusakApprove, handleRusakCreate, handleRusakList, handleRusakReject, handleRusakSelesaikanKlaim
} from '../api/handlers/pembelian_stok.ts';

const HANDLERS: Record<string, (ctx: TenantContext) => Promise<unknown>> = {
  'pembelian.list': handlePembelianList,
  'pembelian.detail': handlePembelianDetail,
  'pembelian.create': handlePembelianCreate,
  'gudang.ringkasan': handleGudangRingkasan,
  'gudang.transfer': handleGudangTransfer,
  'gudang.transferList': handleGudangTransferList,
  'gudang.transferVoid': handleGudangTransferVoid,
  'rusak.list': handleRusakList,
  'rusak.create': handleRusakCreate,
  'rusak.approve': handleRusakApprove,
  'rusak.reject': handleRusakReject,
  'rusak.selesaikanKlaim': handleRusakSelesaikanKlaim,
  'kartuStok.list': handleKartuStokList,
  'kartuStok.delete': handleKartuStokDelete,
  'kartuStok.bersihkanSampah': handleKartuStokBersihkanSampah,
  'opname.list': handleOpnameList,
  'opname.create': handleOpnameCreate,
  'opname.approve': handleOpnameApprove
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  try {
    const body = (await req.json()) as { action?: string; token?: string; payload?: Record<string, unknown> };
    const action = cleanText(body.action, 80);
    const token = cleanText(body.token, 200);
    const payload = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<string, unknown>;
    if (!action) throw new AppError(KODE.VALIDATION, 'Parameter action wajib diisi.');
    if (action === 'sistem.ping') return jsonOk({ warm: true, fn: 'api-inventory', ts: Date.now() });
    const handler = HANDLERS[action];
    if (!handler) throw new AppError(KODE.NOT_FOUND, `Aksi tidak dikenal pada api-inventory: ${action}`);
    const ctx = await authenticateTenantSession(token, action, payload);
    return jsonOk(await handler(ctx));
  } catch (err) {
    if (err instanceof AppError) return jsonError(err.code, err.message, err.detail);
    console.error('[GAFFI-API-INVENTORY-ERROR]', err);
    return jsonError(KODE.SERVER, err instanceof Error ? err.message : 'Terjadi kesalahan pada server.');
  }
});
