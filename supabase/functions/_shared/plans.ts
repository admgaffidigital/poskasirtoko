/**
 * plans.ts — Sumber Kebenaran Tunggal Aturan Paket SaaS GAFFI POS Digital
 *
 * Paket:
 *  - basic     : Gratis selamanya (maks 150 produk, 1 akun owner, riwayat 30 hari, tanpa foto cloud)
 *  - trial_pro : Gratis 90 hari (3 bulan) khusus pendaftaran via kode promo kunjungan toko offline
 *  - pro       : Bisnis Pro Rp 100.000 / bulan (semua fitur terbuka tanpa batas)
 */

export type PlanCode = 'basic' | 'trial_pro' | 'pro';
export type EffectivePlan = 'basic' | 'pro';

export interface PlanLimits {
  maxActiveProducts: number | null; // null = unlimited
  maxUsers: number | null;          // null = unlimited
  historyDays: number | null;       // null = unlimited
  allowPhotoUpload: boolean;
  allowMultiVariant: boolean;
  allowMultiUnit: boolean;
  allowWholesalePrice: boolean;
  allowSplitPayment: boolean;
  allowImportMassal: boolean;
}

export interface TenantPlanRecord {
  plan: string;
  plan_expires_at?: string | null;
  status?: string;
}

export interface ResolvedTenantPlan {
  rawPlan: PlanCode;
  effectivePlan: EffectivePlan;
  isPro: boolean;
  isTrial: boolean;
  isExpired: boolean;
  expiresAt: string | null;
  daysLeft: number | null;
  hargaBulananRp: number;
  limits: PlanLimits;
  labelPaket: string;
}

export const HARGA_PRO_NORMAL_RP = 150000;
export const HARGA_PRO_BULANAN_RP = 99000;
export const DURASI_TRIAL_OFFLINE_HARI = 90;
export const BATAS_TIDAK_AKTIF_HARI = 30;

export const PLAN_LIMITS: Record<EffectivePlan, PlanLimits> = {
  basic: {
    maxActiveProducts: 150,
    maxUsers: 1,
    historyDays: 30,
    allowPhotoUpload: false,
    allowMultiVariant: false,
    allowMultiUnit: false,
    allowWholesalePrice: false,
    allowSplitPayment: false,
    allowImportMassal: false
  },
  pro: {
    maxActiveProducts: null,
    maxUsers: null,
    historyDays: null,
    allowPhotoUpload: true,
    allowMultiVariant: true,
    allowMultiUnit: true,
    allowWholesalePrice: true,
    allowSplitPayment: true,
    allowImportMassal: true
  }
};

/**
 * Daftar aksi API yang mewajibkan paket Bisnis Pro (atau Trial Pro 3 Bulan aktif).
 * Ketika masa Pro/Trial berakhir, aksi-aksi ini otomatis dikunci dengan kode PLAN_REQUIRED
 * tanpa menghapus data lama milik toko.
 */
export const PRO_ONLY_ACTIONS = new Set<string>([
  // Manajemen Multi-User (Kasir & Admin)
  'user.create',
  'user.update',
  'user.resetPin',

  // Upload Foto Cloud & Import Massal Produk
  'produk.uploadFoto',
  'produk.importMassal',

  // Katalog Online Publik
  'katalog.publik',
  'pengaturan.simpanPresetKatalog',

  // Pembelian / Kulakan & Supplier
  'supplier.list',
  'supplier.create',
  'supplier.update',
  'supplier.delete',
  'pembelian.list',
  'pembelian.detail',
  'pembelian.create',

  // Multi-Lokasi Gudang, Kartu Stok, Opname, & Barang Rusak
  'gudang.ringkasan',
  'gudang.transfer',
  'gudang.transferList',
  'gudang.transferVoid',
  'rusak.list',
  'rusak.create',
  'rusak.approve',
  'rusak.reject',
  'rusak.selesaikanKlaim',
  'kartuStok.list',
  'kartuStok.delete',
  'kartuStok.bersihkanSampah',
  'opname.list',
  'opname.create',
  'opname.approve',

  // Hutang, Piutang Tempo, Retur, Deposit, & Loyalti Poin
  'piutang.list',
  'piutang.detail',
  'piutang.bayar',
  'hutang.list',
  'hutang.detail',
  'hutang.bayar',
  'retur.list',
  'retur.detail',
  'retur.create',
  'retur.approve',
  'retur.reject',
  'deposit.tambah',
  'deposit.tarik',
  'deposit.riwayat',
  'hadiah.list',
  'hadiah.create',
  'hadiah.update',
  'hadiah.delete',
  'member.tukarPoin',
  'member.riwayatPoin',
  'member.riwayatTukar',
  'member.batalTukar',
  'member.koreksiPoin',

  // Penawaran RAB, Pengiriman / Surat Jalan, Shift Z-Report
  'penawaran.list',
  'penawaran.create',
  'penawaran.konversi',
  'penawaran.delete',
  'pengiriman.list',
  'pengiriman.updateStatus',
  'shift.list',

  // Laporan Keuangan Lengkap & Tutup Buku Bulanan
  'laporan.pembelian',
  'laporan.labaRugi',
  'laporan.arusKas',
  'laporan.stokValuasi',
  'tutupBuku.rekapHarian',
  'tutupBuku.tutupHarian',
  'tutupBuku.evaluasiBulanan',
  'tutupBuku.tutupBulanan',
  'tutupBuku.bukaKunci',
  'tutupBuku.list',

  // SDM: Pegawai, Absensi, Kasbon, & Slip Gaji
  'pegawai.list',
  'pegawai.create',
  'pegawai.update',
  'pegawai.delete',
  'absensi.harian',
  'absensi.checkin',
  'absensi.checkout',
  'absensi.simpanManual',
  'absensi.rekapBulanan',
  'gaji.hitungDraft',
  'gaji.list',
  'gaji.create',
  'gaji.bayar',
  'gaji.delete',
  'kasbon.list',
  'kasbon.create',
  'kasbon.bayar',
  'kasbon.delete',
  'kasbon.hapusBayar'
]);

/** Daftar modul UI yang terkunci di paket Basic (untuk sinkronisasi badge PRO di frontend) */
export const PRO_ONLY_ROUTES: string[] = [
  'pembelian',
  'gudang',
  'kartu-stok',
  'opname',
  'pricetag',
  'loyalti',
  'supplier',
  'hutang-piutang',
  'retur',
  'pegawai',
  'users'
];

/**
 * Hitung status paket efektif tenant secara real-time.
 * Jika plan = 'pro' atau 'trial_pro' tetapi plan_expires_at sudah lewat,
 * hak akses otomatis kembali menjadi 'basic' (downgrade aman tanpa hapus data).
 */
export function resolveTenantPlan(tenant: TenantPlanRecord, now = new Date()): ResolvedTenantPlan {
  const raw: PlanCode =
    tenant.plan === 'pro' || tenant.plan === 'trial_pro' ? tenant.plan : 'basic';
  const expiresIso = tenant.plan_expires_at ? new Date(tenant.plan_expires_at).toISOString() : null;

  let isExpired = false;
  let daysLeft: number | null = null;

  if (raw !== 'basic' && expiresIso) {
    const diffMs = new Date(expiresIso).getTime() - now.getTime();
    daysLeft = Math.ceil(diffMs / 86400000);
    if (diffMs <= 0) {
      isExpired = true;
      daysLeft = 0;
    }
  }

  const isPro = raw !== 'basic' && !isExpired;
  const effectivePlan: EffectivePlan = isPro ? 'pro' : 'basic';
  const isTrial = raw === 'trial_pro' && !isExpired;

  let labelPaket = 'Basic (Gratis)';
  if (raw === 'pro' && !isExpired) labelPaket = 'Bisnis Pro / Toko Prioritas';
  else if (raw === 'trial_pro' && !isExpired) labelPaket = 'Trial Bisnis Pro (3 Bulan)';
  else if (isExpired) labelPaket = 'Basic (Masa Bisnis Pro Berakhir)';

  return {
    rawPlan: raw,
    effectivePlan,
    isPro,
    isTrial,
    isExpired,
    expiresAt: expiresIso,
    daysLeft,
    hargaBulananRp: HARGA_PRO_BULANAN_RP,
    limits: PLAN_LIMITS[effectivePlan],
    labelPaket
  };
}

export function isActionAllowedForPlan(action: string, resolved: ResolvedTenantPlan): boolean {
  if (resolved.isPro) return true;
  return !PRO_ONLY_ACTIONS.has(action);
}
