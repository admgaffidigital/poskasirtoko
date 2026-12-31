/**
 * supabase/functions/api/index.ts — Gerbang Utama API SaaS GAFFI POS Digital
 *
 * Melayani langsung:
 *  - sistem.ping, saas.daftarToko, saas.cekToko, saas.paketInfo
 *  - auth.login / logout / me / gantiPin
 *  - superAdmin.* (dashboard, tenants, tidak aktif 30 hari, setPlan, promo sales)
 *  - pengaturan.* & user.*
 * Dan meneruskan (proxy transparan) aksi domain lain ke api-master / api-pos
 * sehingga klien bisa memanggil baik 1 pintu /functions/v1/api maupun langsung ke domain function.
 */

import {
  AppError,
  CORS_HEADERS,
  KODE,
  addDaysIso,
  buildDefaultPengaturanRows,
  cleanText,
  getAdminDb,
  jsonError,
  jsonOk,
  requireText,
  touchTenantActivity,
  type TenantContext,
  type TenantRow,
  type UserRow
} from '../_shared/db.ts';
import {
  assertTenantActive,
  authenticateTenantSession,
  formatTenantPublicInfo,
  loadTenantByKode
} from '../_shared/auth.ts';
import {
  generateKodeToko,
  generateSessionToken,
  generateSortableId,
  hashSecret,
  sha256Hex,
  verifySecret
} from '../_shared/crypto.ts';
import {
  BATAS_TIDAK_AKTIF_HARI,
  DURASI_TRIAL_OFFLINE_HARI,
  HARGA_PRO_BULANAN_RP,
  resolveTenantPlan
} from '../_shared/plans.ts';
import {
  handlePengaturanGet,
  handlePengaturanSet,
  handlePengaturanSimpanPresetKatalog,
  handlePengaturanSimpanTema,
  handleSistemBackup,
  handleSistemMaintenance,
  handleSistemPercantikSheet,
  handleSistemResetGoLive,
  handleUserCreate,
  handleUserList,
  handleUserResetPin,
  handleUserUpdate
} from './handlers/pengaturan_user.ts';
import {
  handleAddonMemberList,
  handleAddonMemberPesan,
  handleAddonMemberRiwayat,
  handleAddonPesanPublik,
  handleAddonPublikList,
  handleSuperAdminAddonDelete,
  handleSuperAdminAddonList,
  handleSuperAdminAddonOrders,
  handleSuperAdminAddonSave,
  handleSuperAdminAddonUpdateOrder,
  handleSuperAdminAddonUploadFoto
} from './handlers/addon.ts';
import {
  handleLandingPublikData,
  handleSuperAdminLandingDeleteCustomer,
  handleSuperAdminLandingDeleteGuide,
  handleSuperAdminLandingGet,
  handleSuperAdminLandingSaveConfig,
  handleSuperAdminLandingSaveCustomer,
  handleSuperAdminLandingSaveGuide,
  handleSuperAdminLandingUploadFoto
} from './handlers/landing.ts';

interface RequestBody {
  action?: string;
  token?: string;
  tenant_kode?: string;
  payload?: Record<string, unknown>;
}

const MASTER_ACTIONS = new Set([
  'katalog.publik',
  'kategori.list', 'kategori.create', 'kategori.update', 'kategori.delete',
  'produk.list', 'produk.create', 'produk.update', 'produk.delete', 'produk.uploadFoto', 'produk.importMassal',
  'pelanggan.list', 'pelanggan.detail', 'pelanggan.create', 'pelanggan.update', 'pelanggan.delete',
  'supplier.list', 'supplier.create', 'supplier.update', 'supplier.delete'
]);

const POS_ACTIONS = new Set([
  'sistem.bootstrap',
  'shift.aktif', 'shift.buka', 'shift.tutup', 'shift.list',
  'penjualan.pending.save', 'penjualan.pending.list', 'penjualan.pending.delete',
  'penjualan.create', 'penjualan.list', 'penjualan.detail', 'penjualan.shiftKasir', 'penjualan.void'
]);

const INVENTORY_ACTIONS = new Set([
  'pembelian.list', 'pembelian.detail', 'pembelian.create',
  'gudang.ringkasan', 'gudang.transfer', 'gudang.transferList', 'gudang.transferVoid',
  'rusak.list', 'rusak.create', 'rusak.approve', 'rusak.reject', 'rusak.selesaikanKlaim',
  'kartuStok.list', 'kartuStok.delete', 'kartuStok.bersihkanSampah',
  'opname.list', 'opname.create', 'opname.approve'
]);

const FINANCE_ACTIONS = new Set([
  'piutang.list', 'piutang.detail', 'piutang.bayar',
  'hutang.list', 'hutang.detail', 'hutang.bayar',
  'retur.list', 'retur.detail', 'retur.create', 'retur.approve', 'retur.reject',
  'deposit.tambah', 'deposit.tarik', 'deposit.riwayat',
  'hadiah.list', 'hadiah.create', 'hadiah.update', 'hadiah.delete',
  'member.tukarPoin', 'member.riwayatPoin', 'member.riwayatTukar', 'member.batalTukar', 'member.koreksiPoin',
  'biaya.list', 'biaya.create', 'biaya.delete',
  'penawaran.list', 'penawaran.create', 'penawaran.konversi', 'penawaran.delete',
  'pengiriman.list', 'pengiriman.updateStatus'
]);

const REPORTS_ACTIONS = new Set([
  'laporan.dashboard', 'laporan.penjualan', 'laporan.pembelian', 'laporan.labaRugi', 'laporan.arusKas', 'laporan.stokValuasi',
  'tutupBuku.rekapHarian', 'tutupBuku.tutupHarian', 'tutupBuku.evaluasiBulanan', 'tutupBuku.tutupBulanan', 'tutupBuku.bukaKunci', 'tutupBuku.list'
]);

const HR_ACTIONS = new Set([
  'pegawai.list', 'pegawai.create', 'pegawai.update', 'pegawai.delete',
  'absensi.harian', 'absensi.checkin', 'absensi.checkout', 'absensi.simpanManual', 'absensi.rekapBulanan',
  'gaji.hitungDraft', 'gaji.list', 'gaji.create', 'gaji.bayar', 'gaji.delete',
  'kasbon.list', 'kasbon.create', 'kasbon.bayar', 'kasbon.delete', 'kasbon.hapusBayar'
]);

async function proxyToDomainFunction(fnSlug: string, body: RequestBody): Promise<Response> {
  const baseUrl = Deno.env.get('SUPABASE_URL');
  if (!baseUrl) throw new AppError(KODE.SERVER, 'SUPABASE_URL tidak tersedia.');
  const resp = await fetch(`${baseUrl}/functions/v1/${fnSlug}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const text = await resp.text();
  return new Response(text, {
    status: resp.status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
  });
}

async function authenticateSuperAdmin(tokenRaw: string) {
  const token = cleanText(tokenRaw, 200);
  if (!token) throw new AppError(KODE.AUTH_REQUIRED, 'Login Super Admin diperlukan.');
  const db = getAdminDb();
  const tokenHash = await sha256Hex(token);
  const { data: sesi } = await db
    .from('super_admin_sessions')
    .select('id, super_admin_id, kedaluwarsa')
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (!sesi || new Date(sesi.kedaluwarsa).getTime() <= Date.now()) {
    throw new AppError(KODE.AUTH_INVALID, 'Sesi Super Admin tidak valid atau kedaluwarsa.');
  }
  const { data: admin } = await db
    .from('super_admins')
    .select('id, username, nama, aktif')
    .eq('id', sesi.super_admin_id)
    .maybeSingle();
  if (!admin || !admin.aktif) throw new AppError(KODE.FORBIDDEN, 'Akun Super Admin tidak aktif.');

  await db.from('super_admin_sessions').update({ terakhir_aktif: new Date().toISOString() }).eq('id', sesi.id);
  return { sesiId: sesi.id, admin };
}

async function handleDaftarToko(payload: Record<string, unknown>) {
  const namaToko = requireText(payload.nama_toko, 'Nama Toko / Usaha', 2, 120);
  const pemilikNama = requireText(payload.pemilik_nama || payload.nama_owner, 'Nama Pemilik', 2, 100);
  const pemilikHp = cleanText(payload.pemilik_hp || payload.hp, 30);
  const pemilikEmail = cleanText(payload.pemilik_email || payload.email, 120).toLowerCase();
  const alamat = cleanText(payload.alamat, 300);
  const username = requireText(payload.username || 'owner', 'Username Owner', 3, 40)
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
  const pin = cleanText(payload.pin, 12);
  const promoCodeInput = cleanText(payload.kode_promo || payload.promo_code, 40).toUpperCase();

  if (username.length < 3) throw new AppError(KODE.VALIDATION, 'Username minimal 3 karakter alfanumerik.');
  if (!/^\d{6}$/.test(pin)) throw new AppError(KODE.VALIDATION, 'PIN Owner harus terdiri dari tepat 6 digit angka.');

  const db = getAdminDb();
  let planAwal: 'basic' | 'trial_pro' | 'pro' = 'basic';
  let durasiHari = 0;
  let expiresAt: string | null = null;
  let registeredVia: 'mandiri' | 'sales_offline' = 'mandiri';
  let salesRef = '';
  let promoRow: { id: string; kode: string; plan_target: string; durasi_hari: number; sales_nama: string; wilayah: string; kuota_maks: number | null; terpakai: number; berlaku_sampai: string | null; aktif: boolean } | null = null;

  if (promoCodeInput) {
    const { data: prm } = await db.from('promo_codes').select('*').eq('kode', promoCodeInput).maybeSingle();
    if (!prm || !prm.aktif) throw new AppError(KODE.VALIDATION, `Kode promo "${promoCodeInput}" tidak valid atau tidak aktif.`);
    if (prm.berlaku_sampai && new Date(prm.berlaku_sampai).getTime() <= Date.now()) {
      throw new AppError(KODE.VALIDATION, `Kode promo "${promoCodeInput}" sudah melewati masa berlaku.`);
    }
    if (prm.kuota_maks !== null && Number(prm.terpakai || 0) >= Number(prm.kuota_maks)) {
      throw new AppError(KODE.VALIDATION, `Kuota kode promo "${promoCodeInput}" sudah habis.`);
    }
    promoRow = prm;
    planAwal = prm.plan_target === 'pro' ? 'pro' : 'trial_pro';
    durasiHari = Number(prm.durasi_hari || DURASI_TRIAL_OFFLINE_HARI);
    expiresAt = addDaysIso(durasiHari);
    registeredVia = 'sales_offline';
    salesRef = [prm.sales_nama, prm.wilayah].filter(Boolean).join(' - ');
  }

  let kodeToko = '';
  for (let i = 0; i < 6; i++) {
    const kandidat = generateKodeToko('TB');
    const { data: existing } = await db.from('tenants').select('id').eq('kode_toko', kandidat).maybeSingle();
    if (!existing) {
      kodeToko = kandidat;
      break;
    }
  }
  if (!kodeToko) throw new AppError(KODE.SERVER, 'Gagal menghasilkan Kode Toko unik. Coba lagi.');

  const tenantId = generateSortableId('tnt');
  const nowIso = new Date().toISOString();
  const { data: tenantBaru, error: tErr } = await db
    .from('tenants')
    .insert({
      id: tenantId,
      kode_toko: kodeToko,
      nama_toko: namaToko,
      pemilik_nama: pemilikNama,
      pemilik_hp: pemilikHp,
      pemilik_email: pemilikEmail,
      alamat,
      plan: planAwal,
      plan_expires_at: expiresAt,
      status: 'aktif',
      registered_via: registeredVia,
      promo_code_used: promoRow ? promoRow.kode : '',
      sales_ref: salesRef,
      last_activity_at: nowIso
    })
    .select('*')
    .single();
  if (tErr || !tenantBaru) throw new AppError(KODE.SERVER, `Gagal mendaftarkan toko: ${tErr?.message || 'unknown'}`);

  const { hash: pinHash, salt } = await hashSecret(pin);
  const ownerId = generateSortableId('usr');
  const { error: uErr } = await db.from('users').insert({
    id: ownerId,
    tenant_id: tenantId,
    username,
    nama: pemilikNama,
    role: 'owner',
    pin_hash: pinHash,
    salt,
    aktif: true,
    wajib_ganti_pin: false,
    last_login: nowIso,
    created_by: 'system'
  });
  if (uErr) {
    await db.from('tenants').delete().eq('id', tenantId);
    throw new AppError(KODE.SERVER, `Gagal membuat akun owner: ${uErr.message}`);
  }

  const rawToken = generateSessionToken();
  const tokenHash = await sha256Hex(rawToken);
  const sesiExp = new Date(Date.now() + 12 * 3600 * 1000).toISOString();

  await Promise.all([
    db.from('pengaturan').insert(buildDefaultPengaturanRows(tenantId, namaToko, alamat, pemilikHp)),
    db.from('kategori').insert({
      id: generateSortableId('kat'),
      tenant_id: tenantId,
      nama: 'Umum / Material Bangunan',
      parent_id: '',
      urutan: 1,
      created_by: ownerId
    }),
    db.from('sesi').insert({
      id: generateSortableId('ses'),
      tenant_id: tenantId,
      user_id: ownerId,
      token_hash: tokenHash,
      kedaluwarsa: sesiExp,
      terakhir_aktif: nowIso,
      perangkat: cleanText(payload.perangkat, 160),
      created_by: ownerId
    }),
    db.from('subscription_logs').insert({
      id: generateSortableId('sub'),
      tenant_id: tenantId,
      aksi: promoRow ? 'register_trial' : 'register_basic',
      plan_sebelum: '',
      plan_sesudah: planAwal,
      durasi_hari: durasiHari,
      nominal_rp: 0,
      expires_at_baru: expiresAt,
      actor_type: 'tenant',
      actor_id: ownerId,
      catatan: promoRow
        ? `Daftar via toko offline dengan kode promo ${promoRow.kode} (Trial Bisnis Pro ${durasiHari} hari).`
        : 'Pendaftaran mandiri Paket Basic (Gratis).'
    }),
    promoRow
      ? db.from('promo_codes').update({ terpakai: Number(promoRow.terpakai || 0) + 1 }).eq('id', promoRow.id)
      : Promise.resolve()
  ]);

  const resolved = resolveTenantPlan(tenantBaru as TenantRow);
  return {
    pesan: promoRow
      ? `Selamat! Usaha "${namaToko}" aktif dengan Trial Bisnis Pro ${durasiHari} hari. Catat Kode Toko Anda: ${kodeToko}`
      : `Selamat! Usaha "${namaToko}" berhasil didaftarkan (Paket Basic Gratis). Catat Kode Toko Anda: ${kodeToko}`,
    token: rawToken,
    kedaluwarsa: sesiExp,
    tenant: formatTenantPublicInfo(tenantBaru as TenantRow, resolved),
    user: { id: ownerId, username, nama: pemilikNama, role: 'owner', wajib_ganti_pin: false }
  };
}

async function handleCekToko(payload: Record<string, unknown>, tenantKodeHeader: string) {
  const kode = cleanText(payload.kode_toko || tenantKodeHeader, 40).toUpperCase();
  const { tenant, resolved } = await loadTenantByKode(kode);
  assertTenantActive(tenant);
  return { tenant: formatTenantPublicInfo(tenant, resolved) };
}

async function handleAuthLogin(payload: Record<string, unknown>, tenantKodeHeader: string) {
  const kode = cleanText(payload.kode_toko || tenantKodeHeader, 40).toUpperCase();
  const username = requireText(payload.username, 'Username', 1, 60).toLowerCase();
  const pin = requireText(payload.pin, 'PIN', 4, 20);
  const perangkat = cleanText(payload.perangkat, 160);

  const { tenant, resolved } = await loadTenantByKode(kode);
  assertTenantActive(tenant);

  const db = getAdminDb();
  const { data: userData } = await db
    .from('users')
    .select('*')
    .eq('tenant_id', tenant.id)
    .ilike('username', username)
    .eq('deleted', false)
    .maybeSingle();

  if (!userData) throw new AppError(KODE.AUTH_INVALID, 'Username atau PIN salah.');
  const user = userData as UserRow;
  if (!user.aktif) throw new AppError(KODE.FORBIDDEN, 'Akun pengguna ini dinonaktifkan oleh Pemilik Toko.');
  if (user.kunci_sampai && new Date(user.kunci_sampai).getTime() > Date.now()) {
    const sisaMenit = Math.ceil((new Date(user.kunci_sampai).getTime() - Date.now()) / 60000);
    throw new AppError(KODE.AUTH_LOCKED, `Terlalu banyak percobaan gagal. Coba lagi dalam ${sisaMenit} menit.`);
  }

  const cocok = await verifySecret(pin, user.pin_hash, user.salt);
  if (!cocok) {
    const gagalBaru = Number(user.gagal_login || 0) + 1;
    const kunciSampai = gagalBaru >= 5 ? new Date(Date.now() + 15 * 60000).toISOString() : null;
    await db.from('users').update({ gagal_login: gagalBaru, kunci_sampai: kunciSampai }).eq('id', user.id);
    throw new AppError(
      kunciSampai ? KODE.AUTH_LOCKED : KODE.AUTH_INVALID,
      kunciSampai
        ? 'PIN salah 5 kali. Akun dikunci sementara selama 15 menit.'
        : `Username atau PIN salah (sisa percobaan: ${Math.max(0, 5 - gagalBaru)}).`
    );
  }

  if (!resolved.isPro && user.role !== 'owner') {
    throw new AppError(
      KODE.PLAN_REQUIRED,
      'Toko ini sedang menggunakan Paket Basic (maks 1 akun Owner). Upgrade ke Bisnis Pro / Toko Prioritas (Promo Rp 99.000/bln) untuk login akun Admin/Kasir.',
      { required_plan: 'pro', harga_bulanan: HARGA_PRO_BULANAN_RP }
    );
  }

  const rawToken = generateSessionToken();
  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const sesiExp = new Date(Date.now() + 12 * 3600 * 1000).toISOString();

  await Promise.all([
    db.from('users').update({ gagal_login: 0, kunci_sampai: null, last_login: nowIso }).eq('id', user.id),
    db.from('sesi').insert({
      id: generateSortableId('ses'),
      tenant_id: tenant.id,
      user_id: user.id,
      token_hash: tokenHash,
      kedaluwarsa: sesiExp,
      terakhir_aktif: nowIso,
      perangkat,
      created_by: user.id
    }),
    touchTenantActivity(db, tenant.id)
  ]);

  return {
    token: rawToken,
    kedaluwarsa: sesiExp,
    tenant: formatTenantPublicInfo(tenant, resolved),
    user: { id: user.id, username: user.username, nama: user.nama, role: user.role, wajib_ganti_pin: user.wajib_ganti_pin }
  };
}

async function handleSuperAdminBootstrap(payload: Record<string, unknown>) {
  const setupKeyEnv = Deno.env.get('BOOTSTRAP_SUPER_ADMIN_KEY') || '';
  const setupKeyReq = cleanText(payload.setup_key, 200);
  if (!setupKeyEnv || setupKeyReq !== setupKeyEnv) {
    throw new AppError(KODE.FORBIDDEN, 'Kunci bootstrap Super Admin tidak valid.');
  }
  const username = requireText(payload.username || 'superadmin', 'Username', 3, 50).toLowerCase();
  const nama = requireText(payload.nama || 'Developer GAFFI POS', 'Nama', 2, 100);
  const password = requireText(payload.password, 'Password', 8, 128);

  const db = getAdminDb();
  const { count } = await db.from('super_admins').select('id', { count: 'exact', head: true });
  if ((count || 0) > 0) throw new AppError(KODE.CONFLICT, 'Super Admin sudah pernah dibuat.');

  const { hash, salt } = await hashSecret(password);
  const id = generateSortableId('sad');
  const { error } = await db.from('super_admins').insert({ id, username, nama, password_hash: hash, salt, aktif: true });
  if (error) throw new AppError(KODE.SERVER, error.message);
  return { pesan: `Super Admin "${username}" berhasil dibuat.`, id, username };
}

async function handleSuperAdminLogin(payload: Record<string, unknown>) {
  const username = requireText(payload.username, 'Username Super Admin', 2, 50).toLowerCase();
  const password = requireText(payload.password || payload.pin, 'Password', 6, 128);
  const db = getAdminDb();

  const { data: admin } = await db.from('super_admins').select('*').ilike('username', username).maybeSingle();
  if (!admin || !admin.aktif) throw new AppError(KODE.AUTH_INVALID, 'Username atau password Super Admin salah.');
  if (admin.kunci_sampai && new Date(admin.kunci_sampai).getTime() > Date.now()) {
    throw new AppError(KODE.AUTH_LOCKED, 'Akun Super Admin terkunci sementara. Coba beberapa menit lagi.');
  }

  const ok = await verifySecret(password, admin.password_hash, admin.salt);
  if (!ok) {
    const gagal = Number(admin.gagal_login || 0) + 1;
    const kunci = gagal >= 5 ? new Date(Date.now() + 15 * 60000).toISOString() : null;
    await db.from('super_admins').update({ gagal_login: gagal, kunci_sampai: kunci }).eq('id', admin.id);
    throw new AppError(KODE.AUTH_INVALID, 'Username atau password Super Admin salah.');
  }

  const rawToken = generateSessionToken();
  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const expIso = new Date(Date.now() + 12 * 3600 * 1000).toISOString();

  await Promise.all([
    db.from('super_admins').update({ gagal_login: 0, kunci_sampai: null, last_login: nowIso }).eq('id', admin.id),
    db.from('super_admin_sessions').insert({
      id: generateSortableId('sas'),
      super_admin_id: admin.id,
      token_hash: tokenHash,
      kedaluwarsa: expIso,
      terakhir_aktif: nowIso,
      perangkat: cleanText(payload.perangkat, 160)
    })
  ]);

  return { token: rawToken, kedaluwarsa: expIso, admin: { id: admin.id, username: admin.username, nama: admin.nama } };
}

async function handleSuperAdminTenantsList(payload: Record<string, unknown>) {
  const db = getAdminDb();
  const filter = cleanText(payload.filter || 'semua', 40).toLowerCase();
  const q = cleanText(payload.q || payload.cari, 100).toLowerCase();

  const { data: rows, error } = await db.from('tenants').select('*').order('created_at', { ascending: false }).limit(500);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const nowMs = Date.now();
  const cutoff30Ms = nowMs - BATAS_TIDAK_AKTIF_HARI * 86400000;

  let items = (rows as TenantRow[]).map((t) => {
    const resolved = resolveTenantPlan(t);
    const lastMs = new Date(t.last_activity_at || t.created_at).getTime();
    const hariTidakAktif = Math.max(0, Math.floor((nowMs - lastMs) / 86400000));
    const isInactive30 = t.status === 'aktif' && lastMs <= cutoff30Ms;
    return {
      ...t,
      effective_plan: resolved.effectivePlan,
      label_paket: resolved.labelPaket,
      is_pro: resolved.isPro,
      is_trial: resolved.isTrial,
      is_expired: resolved.isExpired,
      days_left: resolved.daysLeft,
      hari_tidak_aktif: hariTidakAktif,
      is_inactive_30_hari: isInactive30
    };
  });

  const ringkasan = {
    total_toko: items.length,
    aktif: items.filter((i) => i.status === 'aktif').length,
    nonaktif: items.filter((i) => i.status !== 'aktif').length,
    basic: items.filter((i) => i.status === 'aktif' && i.effective_plan === 'basic').length,
    trial_pro: items.filter((i) => i.status === 'aktif' && i.is_trial).length,
    bisnis_pro: items.filter((i) => i.status === 'aktif' && i.plan === 'pro' && i.is_pro).length,
    tidak_aktif_30_hari: items.filter((i) => i.is_inactive_30_hari).length,
    estimasi_mrr_rp: items.filter((i) => i.status === 'aktif' && i.plan === 'pro' && i.is_pro).length * HARGA_PRO_BULANAN_RP
  };

  if (filter === 'tidak_aktif_30_hari') items = items.filter((i) => i.is_inactive_30_hari);
  else if (filter === 'pro') items = items.filter((i) => i.plan === 'pro' && i.is_pro);
  else if (filter === 'trial_pro') items = items.filter((i) => i.is_trial);
  else if (filter === 'basic') items = items.filter((i) => i.effective_plan === 'basic' && i.status === 'aktif');
  else if (filter === 'nonaktif') items = items.filter((i) => i.status !== 'aktif');

  if (q) {
    items = items.filter((i) =>
      i.kode_toko.toLowerCase().includes(q) ||
      i.nama_toko.toLowerCase().includes(q) ||
      i.pemilik_nama.toLowerCase().includes(q) ||
      i.pemilik_hp.toLowerCase().includes(q) ||
      i.promo_code_used.toLowerCase().includes(q)
    );
  }
  return { ringkasan, items };
}

async function handleSuperAdminSetStatus(admin: { id: string; nama: string }, payload: Record<string, unknown>) {
  const tenantId = requireText(payload.tenant_id, 'ID Toko', 3, 80);
  const status = cleanText(payload.status, 20).toLowerCase();
  if (!['aktif', 'nonaktif', 'suspended'].includes(status)) {
    throw new AppError(KODE.VALIDATION, 'Status harus berupa aktif, nonaktif, atau suspended.');
  }
  const alasan = cleanText(payload.alasan || payload.catatan, 300);
  const db = getAdminDb();
  const { data: before } = await db.from('tenants').select('*').eq('id', tenantId).maybeSingle();
  if (!before) throw new AppError(KODE.NOT_FOUND, 'Toko tidak ditemukan.');

  const nowIso = new Date().toISOString();
  const updateData =
    status === 'aktif'
      ? { status: 'aktif', nonaktif_at: null, nonaktif_alasan: '', last_activity_at: nowIso }
      : { status, nonaktif_at: nowIso, nonaktif_alasan: alasan || 'Dinonaktifkan oleh Admin Developer' };

  await Promise.all([
    db.from('tenants').update(updateData).eq('id', tenantId),
    status !== 'aktif' ? db.from('sesi').update({ deleted: true }).eq('tenant_id', tenantId) : Promise.resolve(),
    db.from('subscription_logs').insert({
      id: generateSortableId('sub'),
      tenant_id: tenantId,
      aksi: status === 'aktif' ? 'reactivate' : (status === 'suspended' ? 'suspend' : 'deactivate_inactive'),
      plan_sebelum: before.plan,
      plan_sesudah: before.plan,
      actor_type: 'super_admin',
      actor_id: admin.id,
      catatan: alasan || `Status diubah menjadi ${status} oleh ${admin.nama}.`
    })
  ]);
  return { pesan: `Status toko ${before.kode_toko} berhasil diubah menjadi ${status}.` };
}

async function handleSuperAdminNonaktifkanMassal30Hari(admin: { id: string; nama: string }, payload: Record<string, unknown>) {
  const hariBatas = Math.max(7, Math.min(365, Number(payload.hari_tidak_aktif) || BATAS_TIDAK_AKTIF_HARI));
  const cutoffIso = new Date(Date.now() - hariBatas * 86400000).toISOString();
  const db = getAdminDb();

  const { data: targets, error } = await db.from('tenants').select('id, kode_toko, plan').eq('status', 'aktif').lte('last_activity_at', cutoffIso);
  if (error) throw new AppError(KODE.SERVER, error.message);
  if (!targets || targets.length === 0) {
    return { pesan: `Tidak ada toko aktif yang tidak beroperasi selama >= ${hariBatas} hari.`, total_dinonaktifkan: 0 };
  }

  const nowIso = new Date().toISOString();
  const ids = targets.map((t) => t.id);
  const alasan = cleanText(payload.alasan, 250) || `Tidak aktif selama >= ${hariBatas} hari (pembersihan berkala).`;

  await Promise.all([
    db.from('tenants').update({ status: 'nonaktif', nonaktif_at: nowIso, nonaktif_alasan: alasan }).in('id', ids),
    db.from('sesi').update({ deleted: true }).in('tenant_id', ids),
    db.from('subscription_logs').insert(
      targets.map((t) => ({
        id: generateSortableId('sub'),
        tenant_id: t.id,
        aksi: 'deactivate_inactive',
        plan_sebelum: t.plan,
        plan_sesudah: t.plan,
        actor_type: 'super_admin',
        actor_id: admin.id,
        catatan: alasan
      }))
    )
  ]);

  return { pesan: `Berhasil menonaktifkan ${targets.length} toko yang tidak aktif >= ${hariBatas} hari.`, total_dinonaktifkan: targets.length, kode_toko: targets.map((t) => t.kode_toko) };
}

async function handleSuperAdminSetPlan(admin: { id: string; nama: string }, payload: Record<string, unknown>) {
  const tenantId = requireText(payload.tenant_id, 'ID Toko', 3, 80);
  const planTarget = cleanText(payload.plan, 20).toLowerCase();
  if (!['basic', 'trial_pro', 'pro'].includes(planTarget)) throw new AppError(KODE.VALIDATION, 'Plan harus basic, trial_pro, atau pro.');

  const db = getAdminDb();
  const { data: before } = await db.from('tenants').select('*').eq('id', tenantId).maybeSingle();
  if (!before) throw new AppError(KODE.NOT_FOUND, 'Toko tidak ditemukan.');

  let durasiHari = 0;
  let expiresAt: string | null = null;
  let nominalRp = 0;

  if (planTarget === 'trial_pro') {
    durasiHari = Math.max(1, Math.min(365, Number(payload.durasi_hari) || DURASI_TRIAL_OFFLINE_HARI));
    expiresAt = addDaysIso(durasiHari);
  } else if (planTarget === 'pro') {
    const bulan = Math.max(1, Math.min(36, Number(payload.bulan) || 1));
    durasiHari = Number(payload.durasi_hari) || bulan * 30;
    const baseDate = before.plan === 'pro' && before.plan_expires_at && new Date(before.plan_expires_at).getTime() > Date.now()
      ? new Date(before.plan_expires_at) : new Date();
    expiresAt = addDaysIso(durasiHari, baseDate);
    nominalRp = payload.nominal_rp !== undefined ? Math.max(0, Math.round(Number(payload.nominal_rp) || 0)) : bulan * HARGA_PRO_BULANAN_RP;
  }

  const aksiLog = planTarget === 'basic' ? 'downgrade_basic' : planTarget === 'trial_pro' ? 'register_trial' : before.plan === 'pro' ? 'renew_pro' : 'upgrade_pro';

  await Promise.all([
    db.from('tenants').update({ plan: planTarget, plan_expires_at: expiresAt, status: 'aktif', nonaktif_at: null, nonaktif_alasan: '' }).eq('id', tenantId),
    db.from('subscription_logs').insert({
      id: generateSortableId('sub'),
      tenant_id: tenantId,
      aksi: aksiLog,
      plan_sebelum: before.plan,
      plan_sesudah: planTarget,
      durasi_hari: durasiHari,
      nominal_rp: nominalRp,
      metode_bayar: cleanText(payload.metode_bayar, 40),
      referensi: cleanText(payload.referensi, 120),
      expires_at_baru: expiresAt,
      actor_type: 'super_admin',
      actor_id: admin.id,
      catatan: cleanText(payload.catatan, 300) || `Perubahan paket ke ${planTarget} oleh ${admin.nama}.`
    })
  ]);
  return { pesan: `Paket toko ${before.kode_toko} berhasil diperbarui ke ${planTarget}.`, plan: planTarget, plan_expires_at: expiresAt, nominal_rp: nominalRp };
}

async function handleSuperAdminPromoCreate(payload: Record<string, unknown>) {
  const kode = requireText(payload.kode, 'Kode Promo', 3, 30).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const nama = requireText(payload.nama, 'Nama Promo', 3, 120);
  const durasiHari = Math.max(1, Math.min(365, Number(payload.durasi_hari) || DURASI_TRIAL_OFFLINE_HARI));
  const kuotaMaks = payload.kuota_maks ? Math.max(1, Number(payload.kuota_maks)) : null;

  const db = getAdminDb();
  const { data, error } = await db
    .from('promo_codes')
    .insert({
      id: generateSortableId('prm'),
      kode,
      nama,
      plan_target: payload.plan_target === 'pro' ? 'pro' : 'trial_pro',
      durasi_hari: durasiHari,
      sales_nama: cleanText(payload.sales_nama, 100),
      wilayah: cleanText(payload.wilayah, 100),
      kuota_maks: kuotaMaks,
      berlaku_sampai: payload.berlaku_sampai ? new Date(String(payload.berlaku_sampai)).toISOString() : null,
      aktif: true,
      catatan: cleanText(payload.catatan, 300)
    })
    .select('*')
    .single();
  if (error) {
    if (error.code === '23505') throw new AppError(KODE.CONFLICT, `Kode promo "${kode}" sudah digunakan.`);
    throw new AppError(KODE.SERVER, error.message);
  }
  return { pesan: `Kode promo "${kode}" (${durasiHari} hari) berhasil dibuat.`, item: data };
}

const LOCAL_HANDLERS: Record<string, (ctx: TenantContext) => Promise<unknown>> = {
  'pengaturan.get': handlePengaturanGet,
  'pengaturan.set': handlePengaturanSet,
  'pengaturan.simpanTema': handlePengaturanSimpanTema,
  'pengaturan.simpanPresetKatalog': handlePengaturanSimpanPresetKatalog,
  'user.list': handleUserList,
  'user.create': handleUserCreate,
  'user.update': handleUserUpdate,
  'user.resetPin': handleUserResetPin,
  'addon.list': handleAddonMemberList,
  'addon.pesan': handleAddonMemberPesan,
  'addon.riwayat': handleAddonMemberRiwayat,
  'sistem.backup': handleSistemBackup,
  'sistem.resetGoLive': handleSistemResetGoLive,
  'sistem.maintenance': handleSistemMaintenance,
  'sistem.percantikSheet': handleSistemPercantikSheet
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method === 'GET') {
    return jsonOk({
      service: 'GAFFI POS Digital SaaS API',
      engine: 'Supabase PostgreSQL + Edge Functions',
      phase: 3,
      harga_pro_bulanan_rp: HARGA_PRO_BULANAN_RP,
      trial_offline_hari: DURASI_TRIAL_OFFLINE_HARI,
      waktu_server: new Date().toISOString()
    });
  }

  try {
    let body: RequestBody;
    try {
      body = (await req.json()) as RequestBody;
    } catch {
      throw new AppError(KODE.VALIDATION, 'Format body JSON tidak valid.');
    }

    const action = cleanText(body.action, 80);
    const token = cleanText(body.token, 200);
    const tenantKode = cleanText(body.tenant_kode, 40).toUpperCase();
    const payload = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<string, unknown>;

    if (!action) throw new AppError(KODE.VALIDATION, 'Parameter action wajib diisi.');

    // Delegasi transparan ke domain function masing-masing
    if (MASTER_ACTIONS.has(action)) return await proxyToDomainFunction('api-master', body);
    if (POS_ACTIONS.has(action)) return await proxyToDomainFunction('api-pos', body);
    if (INVENTORY_ACTIONS.has(action)) return await proxyToDomainFunction('api-inventory', body);
    if (FINANCE_ACTIONS.has(action)) return await proxyToDomainFunction('api-finance', body);
    if (REPORTS_ACTIONS.has(action)) return await proxyToDomainFunction('api-reports', body);
    if (HR_ACTIONS.has(action)) return await proxyToDomainFunction('api-hr', body);

    if (action === 'sistem.ping') {
      return jsonOk({ status: 'online', engine: 'supabase', phase: 3, waktu: new Date().toISOString(), harga_pro_bulanan: HARGA_PRO_BULANAN_RP });
    }
    if (action === 'saas.daftarToko') return jsonOk(await handleDaftarToko(payload));
    if (action === 'saas.cekToko') return jsonOk(await handleCekToko(payload, tenantKode));
    if (action === 'addon.publikList') return jsonOk(await handleAddonPublikList());
    if (action === 'addon.pesanPublik') return jsonOk(await handleAddonPesanPublik(payload));
    if (action === 'landing.publikData') return jsonOk(await handleLandingPublikData());
    if (action === 'auth.login') return jsonOk(await handleAuthLogin(payload, tenantKode));

    if (action === 'superAdmin.bootstrap') return jsonOk(await handleSuperAdminBootstrap(payload));
    if (action === 'superAdmin.login') return jsonOk(await handleSuperAdminLogin(payload));

    if (action.startsWith('superAdmin.')) {
      const { sesiId, admin } = await authenticateSuperAdmin(token);
      const db = getAdminDb();
      if (action === 'superAdmin.logout') {
        await db.from('super_admin_sessions').delete().eq('id', sesiId);
        return jsonOk({ pesan: 'Logout Super Admin berhasil.' });
      }
      if (action === 'superAdmin.tenants.list' || action === 'superAdmin.dashboard') return jsonOk(await handleSuperAdminTenantsList(payload));
      if (action === 'superAdmin.tenants.setStatus') return jsonOk(await handleSuperAdminSetStatus(admin, payload));
      if (action === 'superAdmin.tenants.nonaktifkanMassal30Hari') return jsonOk(await handleSuperAdminNonaktifkanMassal30Hari(admin, payload));
      if (action === 'superAdmin.tenants.setPlan') return jsonOk(await handleSuperAdminSetPlan(admin, payload));
      if (action === 'superAdmin.promo.list') {
        const { data, error } = await db.from('promo_codes').select('*').order('created_at', { ascending: false });
        if (error) throw new AppError(KODE.SERVER, error.message);
        return jsonOk({ items: data || [] });
      }
      if (action === 'superAdmin.promo.create') return jsonOk(await handleSuperAdminPromoCreate(payload));
      if (action === 'superAdmin.promo.toggle') {
        const id = requireText(payload.id, 'ID Promo', 3, 80);
        const aktif = Boolean(payload.aktif);
        const { error } = await db.from('promo_codes').update({ aktif }).eq('id', id);
        if (error) throw new AppError(KODE.SERVER, error.message);
        return jsonOk({ pesan: `Kode promo ${aktif ? 'diaktifkan' : 'dinonaktifkan'}.` });
      }
      if (action === 'superAdmin.addon.list') return jsonOk(await handleSuperAdminAddonList());
      if (action === 'superAdmin.addon.save') return jsonOk(await handleSuperAdminAddonSave(payload));
      if (action === 'superAdmin.addon.uploadFoto') return jsonOk(await handleSuperAdminAddonUploadFoto(payload));
      if (action === 'superAdmin.addon.delete') return jsonOk(await handleSuperAdminAddonDelete(payload));
      if (action === 'superAdmin.addon.orders') return jsonOk(await handleSuperAdminAddonOrders(payload));
      if (action === 'superAdmin.addon.updateOrder') return jsonOk(await handleSuperAdminAddonUpdateOrder(payload));
      if (action === 'superAdmin.landing.get') return jsonOk(await handleSuperAdminLandingGet());
      if (action === 'superAdmin.landing.saveConfig') return jsonOk(await handleSuperAdminLandingSaveConfig(payload));
      if (action === 'superAdmin.landing.saveGuide') return jsonOk(await handleSuperAdminLandingSaveGuide(payload));
      if (action === 'superAdmin.landing.deleteGuide') return jsonOk(await handleSuperAdminLandingDeleteGuide(payload));
      if (action === 'superAdmin.landing.saveCustomer') return jsonOk(await handleSuperAdminLandingSaveCustomer(payload));
      if (action === 'superAdmin.landing.deleteCustomer') return jsonOk(await handleSuperAdminLandingDeleteCustomer(payload));
      if (action === 'superAdmin.landing.uploadFoto') return jsonOk(await handleSuperAdminLandingUploadFoto(payload));
      throw new AppError(KODE.NOT_FOUND, `Aksi Super Admin tidak dikenal: ${action}`);
    }

    const ctx = await authenticateTenantSession(token, action, payload);
    if (action === 'auth.logout') {
      await ctx.db.from('sesi').update({ deleted: true }).eq('id', ctx.sesiId);
      return jsonOk({ pesan: 'Logout berhasil.' });
    }
    if (action === 'auth.me' || action === 'saas.paketInfo') {
      const { count: produkAktifCount } = await ctx.db
        .from('produk')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', ctx.tenant.id)
        .eq('deleted', false)
        .eq('aktif', true);
      return jsonOk({
        user: { id: ctx.user.id, username: ctx.user.username, nama: ctx.user.nama, role: ctx.user.role, wajib_ganti_pin: ctx.user.wajib_ganti_pin },
        tenant: formatTenantPublicInfo(ctx.tenant, ctx.resolved),
        pemakaian: { produk_aktif: produkAktifCount || 0, maks_produk_aktif: ctx.resolved.limits.maxActiveProducts }
      });
    }
    if (action === 'auth.gantiPin') {
      const pinLama = requireText(payload.pin_lama, 'PIN Lama', 4, 20);
      const pinBaru = cleanText(payload.pin_baru, 12);
      if (!/^\d{6}$/.test(pinBaru)) throw new AppError(KODE.VALIDATION, 'PIN Baru harus terdiri dari tepat 6 digit angka.');
      const cocok = await verifySecret(pinLama, ctx.user.pin_hash, ctx.user.salt);
      if (!cocok) throw new AppError(KODE.AUTH_INVALID, 'PIN lama tidak cocok.');
      const { hash, salt } = await hashSecret(pinBaru);
      await ctx.db.from('users').update({ pin_hash: hash, salt, wajib_ganti_pin: false }).eq('id', ctx.user.id);
      return jsonOk({ pesan: 'PIN berhasil diperbarui.' });
    }

    const localHandler = LOCAL_HANDLERS[action];
    if (localHandler) return jsonOk(await localHandler(ctx));

    throw new AppError(KODE.NOT_IMPLEMENTED, `Handler Supabase untuk aksi "${action}" sedang disiapkan pada Tahap 3.`);
  } catch (err) {
    if (err instanceof AppError) return jsonError(err.code, err.message, err.detail);
    console.error('[GAFFI-API-ERROR]', err);
    return jsonError(KODE.SERVER, err instanceof Error ? err.message : 'Terjadi kesalahan pada server.');
  }
});
