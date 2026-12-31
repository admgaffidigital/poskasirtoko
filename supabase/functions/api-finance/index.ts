/**
 * supabase/functions/api-finance/index.ts — Domain Edge Function:
 * Piutang, Hutang, Retur, Deposit, Hadiah & Poin Member, Biaya, Penawaran RAB, & Pengiriman
 */

import { AppError, CORS_HEADERS, KODE, cleanText, jsonError, jsonOk, type TenantContext } from '../_shared/db.ts';
import { authenticateTenantSession } from '../_shared/auth.ts';
import {
  handleBiayaCreate, handleBiayaDelete, handleBiayaList,
  handleDepositRiwayat, handleDepositTambah, handleDepositTarik,
  handleHadiahCreate, handleHadiahDelete, handleHadiahList, handleHadiahUpdate,
  handleHutangBayar, handleHutangDetail, handleHutangList,
  handleMemberBatalTukar, handleMemberKoreksiPoin, handleMemberRiwayatPoin, handleMemberRiwayatTukar, handleMemberTukarPoin,
  handlePenawaranCreate, handlePenawaranDelete, handlePenawaranKonversi, handlePenawaranList,
  handlePengirimanList, handlePengirimanUpdateStatus,
  handlePiutangBayar, handlePiutangDetail, handlePiutangList,
  handleReturApprove, handleReturCreate, handleReturDetail, handleReturList, handleReturReject
} from '../api/handlers/keuangan_loyalti.ts';

const HANDLERS: Record<string, (ctx: TenantContext) => Promise<unknown>> = {
  'piutang.list': handlePiutangList,
  'piutang.detail': handlePiutangDetail,
  'piutang.bayar': handlePiutangBayar,
  'hutang.list': handleHutangList,
  'hutang.detail': handleHutangDetail,
  'hutang.bayar': handleHutangBayar,
  'retur.list': handleReturList,
  'retur.detail': handleReturDetail,
  'retur.create': handleReturCreate,
  'retur.approve': handleReturApprove,
  'retur.reject': handleReturReject,
  'deposit.tambah': handleDepositTambah,
  'deposit.tarik': handleDepositTarik,
  'deposit.riwayat': handleDepositRiwayat,
  'hadiah.list': handleHadiahList,
  'hadiah.create': handleHadiahCreate,
  'hadiah.update': handleHadiahUpdate,
  'hadiah.delete': handleHadiahDelete,
  'member.tukarPoin': handleMemberTukarPoin,
  'member.riwayatPoin': handleMemberRiwayatPoin,
  'member.riwayatTukar': handleMemberRiwayatTukar,
  'member.batalTukar': handleMemberBatalTukar,
  'member.koreksiPoin': handleMemberKoreksiPoin,
  'biaya.list': handleBiayaList,
  'biaya.create': handleBiayaCreate,
  'biaya.delete': handleBiayaDelete,
  'penawaran.list': handlePenawaranList,
  'penawaran.create': handlePenawaranCreate,
  'penawaran.konversi': handlePenawaranKonversi,
  'penawaran.delete': handlePenawaranDelete,
  'pengiriman.list': handlePengirimanList,
  'pengiriman.updateStatus': handlePengirimanUpdateStatus
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  try {
    const body = (await req.json()) as { action?: string; token?: string; payload?: Record<string, unknown> };
    const action = cleanText(body.action, 80);
    const token = cleanText(body.token, 200);
    const payload = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<string, unknown>;
    if (!action) throw new AppError(KODE.VALIDATION, 'Parameter action wajib diisi.');
    if (action === 'sistem.ping') return jsonOk({ warm: true, fn: 'api-finance', ts: Date.now() });
    const handler = HANDLERS[action];
    if (!handler) throw new AppError(KODE.NOT_FOUND, `Aksi tidak dikenal pada api-finance: ${action}`);
    const ctx = await authenticateTenantSession(token, action, payload);
    return jsonOk(await handler(ctx));
  } catch (err) {
    if (err instanceof AppError) return jsonError(err.code, err.message, err.detail);
    console.error('[GAFFI-API-FINANCE-ERROR]', err);
    return jsonError(KODE.SERVER, err instanceof Error ? err.message : 'Terjadi kesalahan pada server.');
  }
});
