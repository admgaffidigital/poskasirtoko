/**
 * supabase/functions/api-hr/index.ts — Domain Edge Function:
 * Pegawai, Absensi Harian/Bulanan, Penggajian (Slip Gaji), & Kasbon Pegawai
 */

import { AppError, CORS_HEADERS, KODE, cleanText, jsonError, jsonOk, type TenantContext } from '../_shared/db.ts';
import { authenticateTenantSession } from '../_shared/auth.ts';
import {
  handleAbsensiCheckin, handleAbsensiCheckout, handleAbsensiHarian, handleAbsensiRekapBulanan, handleAbsensiSimpanManual,
  handleGajiBayar, handleGajiCreate, handleGajiDelete, handleGajiHitungDraft, handleGajiList,
  handleKasbonBayar, handleKasbonCreate, handleKasbonDelete, handleKasbonHapusBayar, handleKasbonList,
  handlePegawaiCreate, handlePegawaiDelete, handlePegawaiList, handlePegawaiUpdate
} from '../api/handlers/sdm_gaji.ts';

const HANDLERS: Record<string, (ctx: TenantContext) => Promise<unknown>> = {
  'pegawai.list': handlePegawaiList,
  'pegawai.create': handlePegawaiCreate,
  'pegawai.update': handlePegawaiUpdate,
  'pegawai.delete': handlePegawaiDelete,
  'absensi.harian': handleAbsensiHarian,
  'absensi.checkin': handleAbsensiCheckin,
  'absensi.checkout': handleAbsensiCheckout,
  'absensi.simpanManual': handleAbsensiSimpanManual,
  'absensi.rekapBulanan': handleAbsensiRekapBulanan,
  'gaji.hitungDraft': handleGajiHitungDraft,
  'gaji.list': handleGajiList,
  'gaji.create': handleGajiCreate,
  'gaji.bayar': handleGajiBayar,
  'gaji.delete': handleGajiDelete,
  'kasbon.list': handleKasbonList,
  'kasbon.create': handleKasbonCreate,
  'kasbon.bayar': handleKasbonBayar,
  'kasbon.delete': handleKasbonDelete,
  'kasbon.hapusBayar': handleKasbonHapusBayar
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  try {
    const body = (await req.json()) as { action?: string; token?: string; payload?: Record<string, unknown> };
    const action = cleanText(body.action, 80);
    const token = cleanText(body.token, 200);
    const payload = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<string, unknown>;
    if (!action) throw new AppError(KODE.VALIDATION, 'Parameter action wajib diisi.');
    if (action === 'sistem.ping') return jsonOk({ warm: true, fn: 'api-hr', ts: Date.now() });
    const handler = HANDLERS[action];
    if (!handler) throw new AppError(KODE.NOT_FOUND, `Aksi tidak dikenal pada api-hr: ${action}`);
    const ctx = await authenticateTenantSession(token, action, payload);
    return jsonOk(await handler(ctx));
  } catch (err) {
    if (err instanceof AppError) return jsonError(err.code, err.message, err.detail);
    console.error('[GAFFI-API-HR-ERROR]', err);
    return jsonError(KODE.SERVER, err instanceof Error ? err.message : 'Terjadi kesalahan pada server.');
  }
});
