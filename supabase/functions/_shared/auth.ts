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

export async function authenticateTenantSession(
  tokenRaw: string,
  action: string,
  payload: Record<string, unknown>
): Promise<TenantContext> {
  const token = cleanText(tokenRaw, 200);
  if (!token) throw new AppError(KODE.AUTH_REQUIRED, 'Sesi login diperlukan. Silakan masuk terlebih dahulu.');
  const db = getAdminDb();
  const tokenHash = await sha256Hex(token);

  const { data: sesi, error: sesiErr } = await db
    .from('sesi')
    .select('id, tenant_id, user_id, kedaluwarsa')
    .eq('token_hash', tokenHash)
    .eq('deleted', false)
    .maybeSingle();

  if (sesiErr) throw new AppError(KODE.SERVER, sesiErr.message);
  if (!sesi) throw new AppError(KODE.AUTH_INVALID, 'Sesi tidak valid atau telah keluar. Silakan login kembali.');
  if (new Date(sesi.kedaluwarsa).getTime() <= Date.now()) {
    await db.from('sesi').update({ deleted: true }).eq('id', sesi.id);
    throw new AppError(KODE.AUTH_INVALID, 'Sesi login sudah berakhir. Silakan login kembali.');
  }

  const [{ data: tenantData }, { data: userData }] = await Promise.all([
    db.from('tenants').select('*').eq('id', sesi.tenant_id).maybeSingle(),
    db.from('users').select('*').eq('id', sesi.user_id).eq('deleted', false).maybeSingle()
  ]);

  if (!tenantData) throw new AppError(KODE.NOT_FOUND, 'Data toko tidak ditemukan.');
  if (!userData || !userData.aktif) throw new AppError(KODE.AUTH_INVALID, 'Akun pengguna tidak aktif.');

  const { tenant, resolved } = await syncExpiredPlanIfNeeded(tenantData as TenantRow);
  assertTenantActive(tenant);

  const user = userData as UserRow;
  if (!resolved.isPro && user.role !== 'owner' && action !== 'auth.logout') {
    throw new AppError(
      KODE.PLAN_REQUIRED,
      'Paket Bisnis Pro diperlukan untuk akses akun Admin/Kasir. Silakan minta Pemilik Toko berlangganan Bisnis Pro (Rp 100.000/bln).',
      { required_plan: 'pro', harga_bulanan: HARGA_PRO_BULANAN_RP }
    );
  }

  if (!isActionAllowedForPlan(action, resolved)) {
    throw new AppError(
      KODE.PLAN_REQUIRED,
      'Fitur ini termasuk dalam Paket Bisnis Pro (Rp 100.000/bln). Upgrade ke Bisnis Pro untuk membuka semua fitur lengkap.',
      { action, required_plan: 'pro', harga_bulanan: HARGA_PRO_BULANAN_RP }
    );
  }

  await Promise.all([
    db.from('sesi').update({ terakhir_aktif: new Date().toISOString() }).eq('id', sesi.id),
    touchTenantActivity(db, tenant.id)
  ]);

  return { db, sesiId: sesi.id, tenant, resolved, user, payload };
}
