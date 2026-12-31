/**
 * supabase/functions/api-pos/index.ts — Domain Edge Function: POS Kasir, Shift, & Bootstrap
 * Melayani: shift.*, penjualan.*, sistem.bootstrap
 */

import { AppError, CORS_HEADERS, KODE, cleanText, jsonError, jsonOk, type TenantContext } from '../_shared/db.ts';
import { authenticateTenantSession } from '../_shared/auth.ts';
import {
  handlePenjualanCreate,
  handlePenjualanDetail,
  handlePenjualanList,
  handlePenjualanPendingDelete,
  handlePenjualanPendingList,
  handlePenjualanPendingSave,
  handlePenjualanShiftKasir,
  handlePenjualanVoid,
  handleShiftAktif,
  handleShiftBuka,
  handleShiftList,
  handleShiftTutup,
  handleSistemBootstrap
} from '../api/handlers/shift_pos.ts';

const HANDLERS: Record<string, (ctx: TenantContext) => Promise<unknown>> = {
  'sistem.bootstrap': handleSistemBootstrap,
  'shift.aktif': handleShiftAktif,
  'shift.buka': handleShiftBuka,
  'shift.tutup': handleShiftTutup,
  'shift.list': handleShiftList,
  'penjualan.pending.save': handlePenjualanPendingSave,
  'penjualan.pending.list': handlePenjualanPendingList,
  'penjualan.pending.delete': handlePenjualanPendingDelete,
  'penjualan.create': handlePenjualanCreate,
  'penjualan.list': handlePenjualanList,
  'penjualan.detail': handlePenjualanDetail,
  'penjualan.shiftKasir': handlePenjualanShiftKasir,
  'penjualan.void': handlePenjualanVoid
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  try {
    const body = (await req.json()) as { action?: string; token?: string; payload?: Record<string, unknown> };
    const action = cleanText(body.action, 80);
    const token = cleanText(body.token, 200);
    const payload = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<string, unknown>;

    if (!action) throw new AppError(KODE.VALIDATION, 'Parameter action wajib diisi.');
    if (action === 'sistem.ping') return jsonOk({ warm: true, fn: 'api-pos', ts: Date.now() });
    const handler = HANDLERS[action];
    if (!handler) throw new AppError(KODE.NOT_FOUND, `Aksi tidak dikenal pada api-pos: ${action}`);

    const ctx = await authenticateTenantSession(token, action, payload);
    return jsonOk(await handler(ctx));
  } catch (err) {
    if (err instanceof AppError) return jsonError(err.code, err.message, err.detail);
    console.error('[GAFFI-API-POS-ERROR]', err);
    return jsonError(KODE.SERVER, err instanceof Error ? err.message : 'Terjadi kesalahan pada server.');
  }
});
