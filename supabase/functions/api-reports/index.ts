/**
 * supabase/functions/api-reports/index.ts — Domain Edge Function:
 * Laporan Keuangan (Dashboard, Penjualan, Pembelian, Laba Rugi, Arus Kas, Valuasi Stok) & Tutup Buku
 */

import { AppError, CORS_HEADERS, KODE, cleanText, jsonError, jsonOk, type TenantContext } from '../_shared/db.ts';
import { authenticateTenantSession } from '../_shared/auth.ts';
import {
  handleLaporanArusKas, handleLaporanDashboard, handleLaporanLabaRugi,
  handleLaporanPembelian, handleLaporanPenjualan, handleLaporanStokValuasi,
  handleTutupBukuBukaKunci, handleTutupBukuEvaluasiBulanan, handleTutupBukuList,
  handleTutupBukuRekapHarian, handleTutupBukuTutupBulanan, handleTutupBukuTutupHarian
} from '../api/handlers/laporan_tutupbuku.ts';

const HANDLERS: Record<string, (ctx: TenantContext) => Promise<unknown>> = {
  'laporan.dashboard': handleLaporanDashboard,
  'laporan.penjualan': handleLaporanPenjualan,
  'laporan.pembelian': handleLaporanPembelian,
  'laporan.labaRugi': handleLaporanLabaRugi,
  'laporan.arusKas': handleLaporanArusKas,
  'laporan.stokValuasi': handleLaporanStokValuasi,
  'tutupBuku.rekapHarian': handleTutupBukuRekapHarian,
  'tutupBuku.tutupHarian': handleTutupBukuTutupHarian,
  'tutupBuku.evaluasiBulanan': handleTutupBukuEvaluasiBulanan,
  'tutupBuku.tutupBulanan': handleTutupBukuTutupBulanan,
  'tutupBuku.bukaKunci': handleTutupBukuBukaKunci,
  'tutupBuku.list': handleTutupBukuList
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  try {
    const body = (await req.json()) as { action?: string; token?: string; payload?: Record<string, unknown> };
    const action = cleanText(body.action, 80);
    const token = cleanText(body.token, 200);
    const payload = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<string, unknown>;
    if (!action) throw new AppError(KODE.VALIDATION, 'Parameter action wajib diisi.');
    if (action === 'sistem.ping') return jsonOk({ warm: true, fn: 'api-reports', ts: Date.now() });
    const handler = HANDLERS[action];
    if (!handler) throw new AppError(KODE.NOT_FOUND, `Aksi tidak dikenal pada api-reports: ${action}`);
    const ctx = await authenticateTenantSession(token, action, payload);
    return jsonOk(await handler(ctx));
  } catch (err) {
    if (err instanceof AppError) return jsonError(err.code, err.message, err.detail);
    console.error('[GAFFI-API-REPORTS-ERROR]', err);
    return jsonError(KODE.SERVER, err instanceof Error ? err.message : 'Terjadi kesalahan pada server.');
  }
});
