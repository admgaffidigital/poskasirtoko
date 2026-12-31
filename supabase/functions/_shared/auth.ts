/**
 * auth.ts — Shared Tenant & Plan Authentication Middleware untuk seluruh Domain Edge Functions
 */

import {
  AppError,
  KODE,
  cleanText,
  getAdminDb,
  touchTenantActivity,
  type TenantContext,
  type TenantRow,
  type UserRow
} from './db.ts';
import { generateSortableId, sha256Hex } from './crypto.ts';
import {
  HARGA_PRO_BULANAN_RP,
  PRO_ONLY_ROUTES,
  isActionAllowedForPlan,
  resolveTenantPlan,
  type ResolvedTenantPlan
} from './plans.ts';

export function formatTenantPublicInfo(tenant: TenantRow, resolved: ResolvedTenantPlan) {
  return {
    id: tenant.id,
    kode_toko: tenant.kode_toko,
    nama_toko: tenant.nama_toko,
    alamat: tenant.alamat,
    pemilik_hp: tenant.pemilik_hp,
    status: tenant.status,
    plan: resolved.effectivePlan,
    raw_plan: resolved.rawPlan,
    label_paket: resolved.labelPaket,
    is_pro: resolved.isPro,
    is_trial: resolved.isTrial,
    is_expired: resolved.isExpired,
    plan_expires_at: resolved.expiresAt,
    days_left: resolved.daysLeft,
    harga_pro_bulanan: resolved.hargaBulananRp,
    limits: resolved.limits,
    pro_only_routes: PRO_ONLY_ROUTES,
    last_activity_at: tenant.last_activity_at
  };
}

export async function syncExpiredPlanIfNeeded(
  tenant: TenantRow
): Promise<{ tenant: TenantRow; resolved: ResolvedTenantPlan }> {
  const resolved = resolveTenantPlan(tenant);
  if (resolved.isExpired && tenant.plan !== 'basic') {
    const db = getAdminDb();
    await db.from('tenants').update({ plan: 'basic' }).eq('id', tenant.id);
    await db.from('subscription_logs').insert({
      id: generateSortableId('sub'),
      tenant_id: tenant.id,
      aksi: 'downgrade_basic',
      plan_sebelum: tenant.plan,
      plan_sesudah: 'basic',
      durasi_hari: 0,
      nominal_rp: 0,
      expires_at_baru: null,
      actor_type: 'system',
      actor_id: 'auto_expiry',
      catatan: 'Masa aktif paket Bisnis Pro / Trial 3 Bulan telah berakhir — otomatis turun ke paket Basic (data tetap aman).'
    });
    const updatedTenant: TenantRow = { ...tenant, plan: 'basic' };
    return { tenant: updatedTenant, resolved: resolveTenantPlan(updatedTenant) };
  }
  return { tenant, resolved };
}

export async function loadTenantByKode(
  kodeTokoRaw: string
): Promise<{ tenant: TenantRow; resolved: ResolvedTenantPlan }> {
  const kode = cleanText(kodeTokoRaw, 40).toUpperCase();
  if (!kode) throw new AppError(KODE.VALIDATION, 'Kode Toko wajib diisi.');
  const db = getAdminDb();
  const { data, error } = await db.from('tenants').select('*').eq('kode_toko', kode).maybeSingle();
  if (error) throw new AppError(KODE.SERVER, `Gagal membaca data toko: ${error.message}`);
  if (!data) {
    throw new AppError(
      KODE.NOT_FOUND,
      `Kode Toko "${kode}" tidak ditemukan. Periksa kembali atau daftar usaha baru gratis.`
    );
  }
  return syncExpiredPlanIfNeeded(data as TenantRow);
}

export function assertTenantActive(tenant: TenantRow) {
  if (tenant.status !== 'aktif') {
    const alasan = tenant.nonaktif_alasan ? ` Alasan: ${tenant.nonaktif_alasan}` : '';
    throw new AppError(
      KODE.TENANT_INACTIVE,
      `Akun toko ${tenant.kode_toko} sedang dinonaktifkan.${alasan} Hubungi Admin GAFFI POS Digital untuk mengaktifkan kembali (data Anda tetap aman).`,
      { status: tenant.status, kode_toko: tenant.kode_toko }
    );
  }
}

const ACTIVITY_TOUCH_THROTTLE_MS = 5 * 60 * 1000; // Cukup perbarui timestamp aktivitas setiap 5 menit (hemat 2 query tulis per request)

export async function authenticateTenantSession(
  tokenRaw: string,
  action: string,
  payload: Record<string, unknown>
): Promise<TenantContext> {
  const token = cleanText(tokenRaw, 200);
  if (!token) throw new AppError(KODE.AUTH_REQUIRED, 'Sesi login diperlukan. Silakan masuk terlebih dahulu.');
  const db = getAdminDb();
  const tokenHash = await sha256Hex(token);

  // 1-shot Relational JOIN: baca sesi + tenant + user sekaligus dalam 1 round-trip database!
  const { data: sesi, error: sesiErr } = await db
    .from('sesi')
    .select('id, tenant_id, user_id, kedaluwarsa, terakhir_aktif, tenants(*), users(*)')
    .eq('token_hash', tokenHash)
    .eq('deleted', false)
    .maybeSingle();

  if (sesiErr) throw new AppError(KODE.SERVER, sesiErr.message);
  if (!sesi) throw new AppError(KODE.AUTH_INVALID, 'Sesi tidak valid atau telah keluar. Silakan login kembali.');
  const nowMs = Date.now();
  if (new Date(sesi.kedaluwarsa).getTime() <= nowMs) {
    await db.from('sesi').update({ deleted: true }).eq('id', sesi.id);
    throw new AppError(KODE.AUTH_INVALID, 'Sesi login sudah berakhir. Silakan login kembali.');
  }

  const rawTenant = Array.isArray(sesi.tenants) ? sesi.tenants[0] : sesi.tenants;
  const rawUser = Array.isArray(sesi.users) ? sesi.users[0] : sesi.users;
  const tenantData = rawTenant as TenantRow | null;
  const userData = rawUser as (UserRow & { deleted?: boolean }) | null;

  if (!tenantData) throw new AppError(KODE.NOT_FOUND, 'Data toko tidak ditemukan.');
  if (!userData || userData.deleted || !userData.aktif) throw new AppError(KODE.AUTH_INVALID, 'Akun pengguna tidak aktif.');

  const { tenant, resolved } = await syncExpiredPlanIfNeeded(tenantData);
  assertTenantActive(tenant);

  const user = userData as UserRow;
  if (!resolved.isPro && user.role !== 'owner' && action !== 'auth.logout') {
    throw new AppError(
      KODE.PLAN_REQUIRED,
      'Paket Bisnis Pro / Toko Prioritas diperlukan untuk akses akun Admin/Kasir. Silakan minta Pemilik Toko berlangganan Bisnis Pro (Promo Rp 99.000/bln).',
      { required_plan: 'pro', harga_bulanan: HARGA_PRO_BULANAN_RP }
    );
  }

  if (!isActionAllowedForPlan(action, resolved)) {
    throw new AppError(
      KODE.PLAN_REQUIRED,
      'Fitur ini termasuk dalam Paket Bisnis Pro / Toko Prioritas (Promo Rp 99.000/bln). Upgrade ke Bisnis Pro untuk membuka semua fitur lengkap.',
      { action, required_plan: 'pro', harga_bulanan: HARGA_PRO_BULANAN_RP }
    );
  }

  // Throttle penulisan timestamp aktivitas (maks 1x per 5 menit) agar 95%+ request bebas latensi UPDATE
  const lastSesiMs = sesi.terakhir_aktif ? new Date(sesi.terakhir_aktif).getTime() : 0;
  const lastTenantMs = tenant.last_activity_at ? new Date(tenant.last_activity_at).getTime() : 0;
  const touchJobs: Promise<unknown>[] = [];
  if (nowMs - lastSesiMs >= ACTIVITY_TOUCH_THROTTLE_MS) {
    touchJobs.push(db.from('sesi').update({ terakhir_aktif: new Date(nowMs).toISOString() }).eq('id', sesi.id));
  }
  if (nowMs - lastTenantMs >= ACTIVITY_TOUCH_THROTTLE_MS) {
    touchJobs.push(touchTenantActivity(db, tenant.id));
  }
  if (touchJobs.length > 0) {
    await Promise.all(touchJobs);
  }

  return { db, sesiId: sesi.id, tenant, resolved, user, payload };
}
