/**
 * db.ts — Klien Supabase Service Role, Error Baku, & Helper Respon API
 * Kontrak 100% kompatibel dengan frontend/js/api.js:
 *   Request : POST { action, token, tenant_kode, payload }
 *   Response: { ok, data, error, code, detail }
 */

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

export const KODE = {
  AUTH_REQUIRED: 'AUTH_REQUIRED',
  AUTH_INVALID: 'AUTH_INVALID',
  AUTH_LOCKED: 'AUTH_LOCKED',
  FORBIDDEN: 'FORBIDDEN',
  TENANT_INACTIVE: 'TENANT_INACTIVE',
  PLAN_REQUIRED: 'PLAN_REQUIRED',
  PLAN_LIMIT_REACHED: 'PLAN_LIMIT_REACHED',
  VALIDATION: 'VALIDATION',
  NOT_FOUND: 'NOT_FOUND',
  STOK_KURANG: 'STOK_KURANG',
  HARGA_DI_BAWAH_HPP: 'HARGA_DI_BAWAH_HPP',
  LIMIT_KREDIT: 'LIMIT_KREDIT',
  TEMPO_NON_MEMBER: 'TEMPO_NON_MEMBER',
  POIN_KURANG: 'POIN_KURANG',
  CONFLICT: 'CONFLICT',
  NOT_IMPLEMENTED: 'NOT_IMPLEMENTED',
  SERVER: 'SERVER'
} as const;

export type ErrorCode = (typeof KODE)[keyof typeof KODE];

export class AppError extends Error {
  code: ErrorCode;
  detail: unknown;

  constructor(code: ErrorCode, message: string, detail: unknown = null) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.detail = detail;
  }
}

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey'
};

export function jsonOk(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ ok: true, data }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS
    }
  });
}

export function jsonError(code: ErrorCode, message: string, detail: unknown = null, status = 200): Response {
  // Catatan: frontend/js/api.js membaca body JSON { ok: false, error, code, detail }
  // pada HTTP 200 agar konsisten dengan perilaku klien & mudah ditangani di Android WebView.
  return new Response(JSON.stringify({ ok: false, error: message, code, detail }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS
    }
  });
}

let cachedClient: SupabaseClient | null = null;

export function getAdminDb(): SupabaseClient {
  if (cachedClient) return cachedClient;
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    throw new AppError(KODE.SERVER, 'Konfigurasi SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum terpasang.');
  }
  cachedClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return cachedClient;
}

/** Perbarui cap waktu aktivitas terakhir toko (dasar pelacakan tidak aktif >= 30 hari) */
export async function touchTenantActivity(db: SupabaseClient, tenantId: string): Promise<void> {
  if (!tenantId) return;
  await db
    .from('tenants')
    .update({ last_activity_at: new Date().toISOString() })
    .eq('id', tenantId);
}

/** Pengaturan awal saat toko baru mendaftar mandiri */
export function buildDefaultPengaturanRows(tenantId: string, namaToko: string, alamat = '', hp = '') {
  const entries: Array<[string, unknown]> = [
    ['toko_nama', namaToko || 'Toko Bangunan'],
    ['toko_alamat', alamat || ''],
    ['toko_hp', hp || ''],
    ['toko_logo_url', ''],
    ['nota_footer', 'Terima kasih atas kunjungan Anda.\nBarang yang sudah dibeli dapat diretur sesuai ketentuan toko.'],
    ['printer_ukuran', '58'],
    ['printer_jalur', 'otomatis'],
    ['katalog_pdf_presets', []],
    ['tampilan_tema', { theme: 'light', accent: 'orange', fontFamily: 'system', fontPct: 100, fontStyle: 'standar', updatedAt: '' }],
    ['poin_per_rupiah', 10000],
    ['level_member', [
      { nama: 'Reguler', min_belanja: 0, pengali: 1 },
      { nama: 'Silver', min_belanja: 10000000, pengali: 1.2 },
      { nama: 'Gold', min_belanja: 50000000, pengali: 1.5 },
      { nama: 'Platinum', min_belanja: 100000000, pengali: 2 }
    ]],
    ['pajak_aktif', false],
    ['pajak_persen', 11],
    ['pembulatan_aktif', false],
    ['pembulatan_kelipatan', 100],
    ['stok_minus', false],
    ['wajib_buka_shift', false],
    ['tempo_default_hari', 30],
    ['limit_kredit_default', 0],
    ['diskon_maks_kasir_persen', 10],
    ['audit_diskon_persen', 10],
    ['sesi_jam', 12],
    ['login_maks_gagal', 5],
    ['login_kunci_menit', 15],
    ['versi_skema', 2]
  ];
  return entries.map(([key, value]) => ({
    tenant_id: tenantId,
    key,
    value,
    created_by: 'system',
    deleted: false
  }));
}
