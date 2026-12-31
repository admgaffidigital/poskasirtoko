/**
 * db.ts — Klien Supabase Service Role, Error Baku, & Helper Bisnis Inti
 * Kontrak 100% kompatibel dengan frontend/js/api.js:
 *   Request : POST { action, token, tenant_kode, payload }
 *   Response: { ok, data, error, code, detail }
 */

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import { generateSortableId } from './crypto.ts';
import type { ResolvedTenantPlan } from './plans.ts';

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

export interface TenantRow {
  id: string;
  kode_toko: string;
  nama_toko: string;
  pemilik_nama: string;
  pemilik_hp: string;
  pemilik_email: string;
  alamat: string;
  plan: string;
  plan_expires_at: string | null;
  status: string;
  registered_via: string;
  promo_code_used: string;
  sales_ref: string;
  last_activity_at: string;
  nonaktif_at: string | null;
  nonaktif_alasan: string;
  catatan_admin: string;
  created_at: string;
}

export interface UserRow {
  id: string;
  tenant_id: string;
  username: string;
  nama: string;
  role: 'owner' | 'admin' | 'kasir';
  pin_hash: string;
  salt: string;
  aktif: boolean;
  wajib_ganti_pin: boolean;
  gagal_login: number;
  kunci_sampai: string | null;
  last_login: string | null;
  created_at?: string;
}

export interface TenantContext {
  db: SupabaseClient;
  sesiId: string;
  tenant: TenantRow;
  resolved: ResolvedTenantPlan;
  user: UserRow;
  payload: Record<string, unknown>;
}

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
  'Access-Control-Max-Age': '86400'
};

export function jsonOk(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ ok: true, data, error: null, code: null }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
  });
}

export function jsonError(code: ErrorCode, message: string, detail: unknown = null, status = 200): Response {
  return new Response(JSON.stringify({ ok: false, data: detail, error: message, code, detail }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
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

export function cleanText(val: unknown, maxLen = 200): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function requireText(val: unknown, label: string, minLen = 1, maxLen = 200): string {
  const s = cleanText(val, maxLen);
  if (s.length < minLen) {
    throw new AppError(KODE.VALIDATION, `${label} wajib diisi minimal ${minLen} karakter.`);
  }
  return s;
}

export function assertRole(user: UserRow, allowed: Array<'owner' | 'admin' | 'kasir'>): void {
  if (!allowed.includes(user.role)) {
    throw new AppError(KODE.FORBIDDEN, 'Anda tidak memiliki akses untuk tindakan ini.');
  }
}

export function roundQty(n: unknown): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 1000) / 1000;
}

export function toIntRp(n: unknown, fallback = 0): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(num);
}

export function normalizeHp(raw: unknown): string {
  let s = String(raw ?? '').replace(/[^0-9+]/g, '');
  if (s.startsWith('+62')) s = '0' + s.slice(3);
  else if (s.startsWith('62') && s.length >= 9) s = '0' + s.slice(2);
  else if (s.startsWith('8') && s.length >= 8) s = '0' + s;
  return s.replace(/[^0-9]/g, '');
}

/** Format waktu ke WIB (Asia/Jakarta, UTC+7) → "YYYY-MM-DD HH:mm:ss" */
export function formatWib(input?: string | Date | null): string {
  if (input === null || input === '') return '';
  const d = input ? new Date(input) : new Date();
  if (Number.isNaN(d.getTime())) return String(input ?? '');
  const wib = new Date(d.getTime() + 7 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(wib.getUTCDate())} ${pad(wib.getUTCHours())}:${pad(wib.getUTCMinutes())}:${pad(wib.getUTCSeconds())}`;
}

export function todayWibYmd(date = new Date()): string {
  return formatWib(date).slice(0, 10);
}

export function wibDayRangeIso(ymd: string): { startIso: string; endIso: string } {
  return {
    startIso: `${ymd}T00:00:00+07:00`,
    endIso: `${ymd}T23:59:59.999+07:00`
  };
}

export function addDaysIso(days: number, from = new Date()): string {
  return new Date(from.getTime() + days * 86400000).toISOString();
}

export function addDaysYmdWib(days: number, from = new Date()): string {
  return formatWib(new Date(from.getTime() + days * 86400000)).slice(0, 10);
}

/** Generator angka cek EAN-13 valid dari 12 digit */
export function makeEan13(twelveDigits: string): string {
  const digits = twelveDigits.replace(/[^0-9]/g, '').padStart(12, '0').slice(-12);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return digits + String(check);
}

/** Counter atomik via RPC public.next_counter (service_role only) */
export async function nextCounter(db: SupabaseClient, tenantId: string, key: string): Promise<number> {
  const { data, error } = await db.rpc('next_counter', { p_tenant_id: tenantId, p_key: key });
  if (error) throw new AppError(KODE.SERVER, `Gagal menghasilkan nomor dokumen: ${error.message}`);
  return Number(data || 1);
}

export async function nextDocNumber(db: SupabaseClient, tenantId: string, prefix: string, withDate = true): Promise<string> {
  const ymdCompact = todayWibYmd().replace(/-/g, '');
  const key = withDate ? `${prefix}-${ymdCompact}` : prefix;
  const seq = await nextCounter(db, tenantId, key);
  return `${key}-${String(seq).padStart(4, '0')}`;
}

export async function nextAutoBarcode(db: SupabaseClient, tenantId: string): Promise<string> {
  const ymd = todayWibYmd().replace(/-/g, '').slice(2); // yyMMdd
  const seq = await nextCounter(db, tenantId, `BRC-${ymd}`);
  return makeEan13(`20${ymd}${String(seq % 10000).padStart(4, '0')}`);
}

export async function touchTenantActivity(db: SupabaseClient, tenantId: string): Promise<void> {
  if (!tenantId) return;
  await db.from('tenants').update({ last_activity_at: new Date().toISOString() }).eq('id', tenantId);
}

export async function auditLog(
  db: SupabaseClient,
  tenantId: string,
  userId: string,
  aksi: string,
  modul: string,
  refId: string,
  detail: Record<string, unknown> = {}
): Promise<void> {
  await db.from('log_audit').insert({
    id: generateSortableId('aud'),
    tenant_id: tenantId,
    user_id: userId,
    aksi,
    modul,
    ref_id: refId,
    detail_json: detail,
    created_by: userId
  });
}

/** Cek apakah tanggal transaksi jatuh pada periode Tutup Buku Bulanan yang terkunci */
export async function assertPeriodNotLocked(db: SupabaseClient, tenantId: string, dateOrIso?: string | Date): Promise<void> {
  const ymd = typeof dateOrIso === 'string' && /^\d{4}-\d{2}/.test(dateOrIso)
    ? dateOrIso.slice(0, 7)
    : formatWib(dateOrIso ? new Date(dateOrIso) : new Date()).slice(0, 7);

  const { data } = await db
    .from('tutup_buku')
    .select('id, periode')
    .eq('tenant_id', tenantId)
    .eq('tipe', 'bulanan')
    .eq('periode', ymd)
    .eq('status', 'terkunci')
    .eq('deleted', false)
    .maybeSingle();

  if (data) {
    throw new AppError(
      KODE.CONFLICT,
      `Periode ${ymd} sudah ditutup buku (terkunci). Buka kunci Tutup Buku Bulanan terlebih dahulu jika ingin mengubah data pada bulan ini.`
    );
  }
}

export const PENGATURAN_DEFAULT: Record<string, unknown> = {
  toko_nama: 'Toko Bangunan',
  toko_alamat: '',
  toko_hp: '',
  toko_logo_url: '',
  gdrive_folder_foto_id: '',
  nota_footer: 'Terima kasih atas kunjungan Anda.\nBarang yang sudah dibeli dapat diretur sesuai ketentuan toko.',
  printer_ukuran: '58',
  printer_jalur: 'otomatis',
  printer_cetak_logo_thermal: true,
  printer_cetak_logo_dokumen: true,
  printer_logo_ukuran: 'sedang',
  printer_logo_kontras: 160,
  katalog_pdf_presets: [],
  tampilan_tema: {
    theme: 'light',
    accent: 'orange',
    fontFamily: 'system',
    fontPct: 100,
    fontStyle: 'standar',
    updatedAt: ''
  },
  poin_per_rupiah: 10000,
  level_member: [
    { nama: 'Reguler', min_belanja: 0, pengali: 1 },
    { nama: 'Silver', min_belanja: 10000000, pengali: 1.2 },
    { nama: 'Gold', min_belanja: 50000000, pengali: 1.5 },
    { nama: 'Platinum', min_belanja: 100000000, pengali: 2 }
  ],
  pajak_aktif: false,
  pajak_persen: 11,
  pembulatan_aktif: false,
  pembulatan_kelipatan: 100,
  stok_minus: false,
  wajib_buka_shift: false,
  tempo_default_hari: 30,
  limit_kredit_default: 0,
  diskon_maks_kasir_persen: 10,
  audit_diskon_persen: 10,
  sesi_jam: 12,
  login_maks_gagal: 5,
  login_kunci_menit: 15,
  versi_skema: 2
};

export function buildDefaultPengaturanRows(tenantId: string, namaToko: string, alamat = '', hp = '') {
  const merged = {
    ...PENGATURAN_DEFAULT,
    toko_nama: namaToko || 'Toko Bangunan',
    toko_alamat: alamat || '',
    toko_hp: hp || ''
  };
  return Object.entries(merged).map(([key, value]) => ({
    tenant_id: tenantId,
    key,
    value,
    created_by: 'system',
    deleted: false
  }));
}

export async function getPengaturanMap(db: SupabaseClient, tenantId: string): Promise<Record<string, unknown>> {
  const { data } = await db
    .from('pengaturan')
    .select('key, value')
    .eq('tenant_id', tenantId)
    .eq('deleted', false);

  const out: Record<string, unknown> = { ...PENGATURAN_DEFAULT };
  for (const row of data || []) {
    out[row.key] = row.value;
  }
  return out;
}

export function buildTokoInfo(pengaturan: Record<string, unknown>, includeLogo = true) {
  const base = {
    nama: String(pengaturan.toko_nama || 'Toko Bangunan'),
    alamat: String(pengaturan.toko_alamat || ''),
    hp: String(pengaturan.toko_hp || ''),
    nota_footer: String(pengaturan.nota_footer || '')
  };
  return includeLogo ? { ...base, logo: String(pengaturan.toko_logo_url || '') } : base;
}

export function readStockLocation(row: { stok?: unknown; stok_toko?: unknown; stok_gudang?: unknown }) {
  let stokToko = roundQty(row.stok_toko ?? 0);
  const stokGudang = roundQty(row.stok_gudang ?? 0);
  const stokTotalRaw = roundQty(row.stok ?? 0);
  if (stokToko === 0 && stokGudang === 0 && stokTotalRaw !== 0) {
    stokToko = stokTotalRaw;
  }
  return {
    stok_toko: stokToko,
    stok_gudang: stokGudang,
    stok: roundQty(stokToko + stokGudang)
  };
}
