/**
 * pengaturan_user.ts — Handler Pengaturan Toko & Manajemen Pengguna Multi-Tenant
 */

import {
  AppError,
  KODE,
  PENGATURAN_DEFAULT,
  assertRole,
  auditLog,
  buildTokoInfo,
  cleanText,
  formatWib,
  getPengaturanMap,
  requireText,
  type TenantContext
} from '../../_shared/db.ts';
import { generateSortableId, hashSecret } from '../../_shared/crypto.ts';
import { HARGA_PRO_BULANAN_RP } from '../../_shared/plans.ts';

async function savePengaturanKey(ctx: TenantContext, key: string, value: unknown): Promise<void> {
  const { data: existing } = await ctx.db
    .from('pengaturan')
    .select('id')
    .eq('tenant_id', ctx.tenant.id)
    .eq('key', key)
    .eq('deleted', false)
    .maybeSingle();

  if (existing) {
    const { error } = await ctx.db.from('pengaturan').update({ value }).eq('id', existing.id);
    if (error) throw new AppError(KODE.SERVER, error.message);
  } else {
    const { error } = await ctx.db.from('pengaturan').insert({
      id: generateSortableId('cfg'),
      tenant_id: ctx.tenant.id,
      key,
      value,
      created_by: ctx.user.id,
      deleted: false
    });
    if (error) throw new AppError(KODE.SERVER, error.message);
  }
}

export async function handlePengaturanGet(ctx: TenantContext) {
  const pengaturan = await getPengaturanMap(ctx.db, ctx.tenant.id);
  return { pengaturan, toko: buildTokoInfo(pengaturan) };
}

export async function handlePengaturanSet(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const p = ctx.payload;
  const current = await getPengaturanMap(ctx.db, ctx.tenant.id);
  const updates: Array<{ key: string; value: unknown }> = [];

  for (const [key, rawVal] of Object.entries(p)) {
    if (!(key in PENGATURAN_DEFAULT) || key === 'versi_skema') continue;
    let val: unknown = rawVal;

    if (key === 'diskon_maks_kasir_persen' || key === 'audit_diskon_persen' || key === 'pajak_persen') {
      const n = Number(rawVal);
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        throw new AppError(KODE.VALIDATION, `${key} harus angka 0 sampai 100.`);
      }
      val = Math.round(n * 100) / 100;
    } else if (key === 'poin_per_rupiah') {
      const n = Math.round(Number(rawVal));
      if (!Number.isFinite(n) || n < 100) throw new AppError(KODE.VALIDATION, 'Poin per Rupiah minimal 100.');
      val = n;
    } else if (key === 'pembulatan_kelipatan') {
      const n = Math.round(Number(rawVal));
      if (!Number.isFinite(n) || n < 1 || n > 100000) throw new AppError(KODE.VALIDATION, 'Kelipatan pembulatan harus 1..100000.');
      val = n;
    } else if (key === 'sesi_jam') {
      const n = Math.round(Number(rawVal));
      if (!Number.isFinite(n) || n < 1 || n > 168) throw new AppError(KODE.VALIDATION, 'Durasi sesi harus 1..168 jam.');
      val = n;
    } else if (key === 'login_maks_gagal') {
      const n = Math.round(Number(rawVal));
      if (!Number.isFinite(n) || n < 1 || n > 20) throw new AppError(KODE.VALIDATION, 'Maks gagal login harus 1..20.');
      val = n;
    } else if (key === 'login_kunci_menit') {
      const n = Math.round(Number(rawVal));
      if (!Number.isFinite(n) || n < 1 || n > 1440) throw new AppError(KODE.VALIDATION, 'Durasi kunci login harus 1..1440 menit.');
      val = n;
    } else if (key === 'tempo_default_hari') {
      const n = Math.round(Number(rawVal));
      if (!Number.isFinite(n) || n < 1 || n > 365) throw new AppError(KODE.VALIDATION, 'Tempo default harus 1..365 hari.');
      val = n;
    } else if (key === 'limit_kredit_default') {
      const n = Math.round(Number(rawVal));
      if (!Number.isFinite(n) || n < 0) throw new AppError(KODE.VALIDATION, 'Limit kredit default tidak boleh negatif.');
      val = n;
    } else if (key === 'printer_ukuran') {
      val = String(rawVal) === '80' ? '80' : '58';
    } else if (key === 'printer_jalur') {
      const allowed = ['otomatis', 'usb_direct', 'rawbt', 'webbluetooth', 'browser'];
      val = allowed.includes(String(rawVal)) ? String(rawVal) : 'otomatis';
    } else if (key === 'toko_logo_url') {
      const s = String(rawVal ?? '').trim();
      if (s && !s.startsWith('https://') && !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(s)) {
        throw new AppError(KODE.VALIDATION, 'URL logo harus berupa link https:// atau data URI gambar.');
      }
      if (s.startsWith('data:') && s.length > 45000) {
        throw new AppError(KODE.VALIDATION, 'Ukuran data URI logo terlalu besar (maks 45 KB).');
      }
      if (s.startsWith('https://') && s.length > 1000) {
        throw new AppError(KODE.VALIDATION, 'URL logo terlalu panjang (maks 1000 karakter).');
      }
      val = s;
    } else if (key === 'level_member') {
      if (!Array.isArray(rawVal) || rawVal.length === 0) {
        throw new AppError(KODE.VALIDATION, 'Level member harus berupa daftar yang tidak kosong.');
      }
      val = rawVal
        .map((lv: Record<string, unknown>) => {
          const nama = requireText(lv?.nama, 'Nama Level Member', 2, 30);
          const minBelanja = Math.max(0, Math.round(Number(lv?.min_belanja) || 0));
          const pengali = Math.max(0.1, Math.min(10, Math.round((Number(lv?.pengali) || 1) * 100) / 100));
          return { nama, min_belanja: minBelanja, pengali };
        })
        .sort((a, b) => a.min_belanja - b.min_belanja);
    } else if (typeof PENGATURAN_DEFAULT[key] === 'boolean') {
      val = Boolean(rawVal);
    } else if (typeof PENGATURAN_DEFAULT[key] === 'string') {
      val = cleanText(rawVal, 1000);
    }

    updates.push({ key, value: val });
    current[key] = val;
  }

  for (const u of updates) {
    await savePengaturanKey(ctx, u.key, u.value);
  }

  // Sinkronkan nama/alamat/hp toko ke tabel tenants jika diubah
  const tenantSync: Record<string, unknown> = {};
  if (p.toko_nama !== undefined) tenantSync.nama_toko = String(current.toko_nama || ctx.tenant.nama_toko);
  if (p.toko_alamat !== undefined) tenantSync.alamat = String(current.toko_alamat || '');
  if (p.toko_hp !== undefined) tenantSync.pemilik_hp = String(current.toko_hp || '');
  if (Object.keys(tenantSync).length > 0) {
    await ctx.db.from('tenants').update(tenantSync).eq('id', ctx.tenant.id);
  }

  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'pengaturan_update', 'PENGATURAN', ctx.tenant.id, {
    keys: updates.map((u) => u.key)
  });

  return { pengaturan: current, toko: buildTokoInfo(current) };
}

export async function handlePengaturanSimpanTema(ctx: TenantContext) {
  const p = ctx.payload;
  const theme = ['light', 'warm', 'dark'].includes(String(p.theme)) ? String(p.theme) : 'light';
  const accent = ['orange', 'blue', 'emerald', 'teal', 'indigo', 'rose', 'slate'].includes(String(p.accent))
    ? String(p.accent)
    : 'orange';
  const fontFamily = ['system', 'inter', 'jakarta', 'poppins', 'roboto', 'mono'].includes(String(p.fontFamily))
    ? String(p.fontFamily)
    : 'system';
  const fontStyle = ['standar', 'tegas', 'ramping'].includes(String(p.fontStyle)) ? String(p.fontStyle) : 'standar';
  const fontPct = Math.max(85, Math.min(125, Math.round(Number(p.fontPct) || 100)));
  const updatedAt = formatWib();

  const tampilan_tema = {
    theme,
    accent,
    fontFamily,
    fontPct,
    fontStyle,
    updatedAt,
    diubah_oleh: ctx.user.nama || ctx.user.username
  };

  await savePengaturanKey(ctx, 'tampilan_tema', tampilan_tema);

  return { tampilan_tema, waktu_sinkron: updatedAt };
}

export async function handlePengaturanSimpanPresetKatalog(ctx: TenantContext) {
  const raw = ctx.payload.presets;
  if (!Array.isArray(raw)) {
    throw new AppError(KODE.VALIDATION, 'Daftar preset katalog harus berupa array.');
  }
  const nowStr = formatWib();
  const presets = raw.slice(0, 25).map((item: Record<string, unknown>) => {
    const nama = requireText(item?.nama, 'Nama Preset', 1, 80);
    const cfg = (item?.config && typeof item.config === 'object' ? item.config : {}) as Record<string, unknown>;
    return {
      id: cleanText(item?.id, 60) || generateSortableId('prs'),
      nama,
      productIds: Array.isArray(item?.productIds) ? item.productIds.slice(0, 2000).map((x) => String(x)) : [],
      config: {
        judul: cleanText(cfg.judul, 120),
        subjudul: cleanText(cfg.subjudul, 200),
        catatan: cleanText(cfg.catatan, 400),
        layout: ['grid2', 'grid3', 'table'].includes(String(cfg.layout)) ? String(cfg.layout) : 'grid2',
        modeHarga: ['ritel', 'grosir', 'keduanya', 'tanpa_harga'].includes(String(cfg.modeHarga)) ? String(cfg.modeHarga) : 'ritel',
        tema: ['teal', 'orange', 'blue', 'bw'].includes(String(cfg.tema)) ? String(cfg.tema) : 'teal',
        groupByCategory: cfg.groupByCategory !== false,
        showPhoto: cfg.showPhoto !== false,
        showVariants: cfg.showVariants !== false,
        showStock: cfg.showStock !== false,
        showSku: cfg.showSku !== false
      },
      updatedAt: nowStr
    };
  });

  await savePengaturanKey(ctx, 'katalog_pdf_presets', presets);

  return { presets, waktu_sinkron: nowStr };
}

export async function handleUserList(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const { data, error } = await ctx.db
    .from('users')
    .select('id, username, nama, role, aktif, wajib_ganti_pin, gagal_login, kunci_sampai, last_login, created_at')
    .eq('tenant_id', ctx.tenant.id)
    .eq('deleted', false)
    .order('created_at', { ascending: true });

  if (error) throw new AppError(KODE.SERVER, error.message);
  const items = (data || []).map((u) => ({
    ...u,
    kunci_sampai: u.kunci_sampai ? formatWib(u.kunci_sampai) : '',
    last_login: u.last_login ? formatWib(u.last_login) : '',
    created_at: formatWib(u.created_at)
  }));
  return { items };
}

export async function handleUserCreate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  if (!ctx.resolved.isPro) {
    throw new AppError(
      KODE.PLAN_REQUIRED,
      `Paket Basic hanya mendukung 1 akun Owner. Upgrade ke Bisnis Pro (Rp ${HARGA_PRO_BULANAN_RP.toLocaleString('id-ID')}/bln) untuk menambah akun Admin/Kasir.`,
      { required_plan: 'pro' }
    );
  }
  const username = requireText(ctx.payload.username, 'Username', 2, 30);
  if (!/^[a-zA-Z0-9_.-]+$/.test(username)) {
    throw new AppError(KODE.VALIDATION, 'Username hanya boleh berisi huruf, angka, titik, underscore, atau tanda hubung.');
  }
  const nama = requireText(ctx.payload.nama, 'Nama Pengguna', 2, 100);
  const role = ['owner', 'admin', 'kasir'].includes(String(ctx.payload.role))
    ? (String(ctx.payload.role) as 'owner' | 'admin' | 'kasir')
    : 'kasir';
  const pin = cleanText(ctx.payload.pin, 12);
  if (!/^\d{6}$/.test(pin)) throw new AppError(KODE.VALIDATION, 'PIN wajib berupa 6 digit angka.');

  const { data: dup } = await ctx.db
    .from('users')
    .select('id')
    .eq('tenant_id', ctx.tenant.id)
    .ilike('username', username)
    .eq('deleted', false)
    .maybeSingle();
  if (dup) throw new AppError(KODE.CONFLICT, `Username "${username}" sudah dipakai di toko ini.`);

  const { hash, salt } = await hashSecret(pin);
  const id = generateSortableId('usr');
  const { error } = await ctx.db.from('users').insert({
    id,
    tenant_id: ctx.tenant.id,
    username: username.toLowerCase(),
    nama,
    role,
    pin_hash: hash,
    salt,
    aktif: true,
    wajib_ganti_pin: true,
    gagal_login: 0,
    kunci_sampai: null,
    last_login: null,
    created_by: ctx.user.id
  });
  if (error) throw new AppError(KODE.SERVER, error.message);

  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'user_create', 'USER', id, { username, role });
  return { id, username: username.toLowerCase(), nama, role, aktif: true, wajib_ganti_pin: true };
}

export async function handleUserUpdate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const id = requireText(ctx.payload.id, 'ID Pengguna', 3, 80);
  const nama = requireText(ctx.payload.nama, 'Nama Pengguna', 2, 100);
  const role = ['owner', 'admin', 'kasir'].includes(String(ctx.payload.role))
    ? (String(ctx.payload.role) as 'owner' | 'admin' | 'kasir')
    : 'kasir';
  const aktif = ctx.payload.aktif !== false;

  const { data: target } = await ctx.db
    .from('users')
    .select('id, username, role, aktif')
    .eq('tenant_id', ctx.tenant.id)
    .eq('id', id)
    .eq('deleted', false)
    .maybeSingle();
  if (!target) throw new AppError(KODE.NOT_FOUND, 'Pengguna tidak ditemukan.');

  if (id === ctx.user.id && (!aktif || role !== ctx.user.role)) {
    throw new AppError(KODE.VALIDATION, 'Anda tidak dapat menonaktifkan atau mengubah peran akun Anda sendiri.');
  }

  const { error } = await ctx.db
    .from('users')
    .update({ nama, role, aktif })
    .eq('tenant_id', ctx.tenant.id)
    .eq('id', id);
  if (error) throw new AppError(KODE.SERVER, error.message);

  if (!aktif || role !== target.role) {
    await ctx.db.from('sesi').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('user_id', id);
  }

  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'user_update', 'USER', id, { nama, role, aktif });
  return { id, username: target.username, nama, role, aktif };
}

export async function handleUserResetPin(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const id = requireText(ctx.payload.id, 'ID Pengguna', 3, 80);
  const pinBaru = cleanText(ctx.payload.pin_baru, 12);
  if (!/^\d{6}$/.test(pinBaru)) throw new AppError(KODE.VALIDATION, 'PIN baru wajib berupa 6 digit angka.');

  const { data: target } = await ctx.db
    .from('users')
    .select('id, username')
    .eq('tenant_id', ctx.tenant.id)
    .eq('id', id)
    .eq('deleted', false)
    .maybeSingle();
  if (!target) throw new AppError(KODE.NOT_FOUND, 'Pengguna tidak ditemukan.');

  const { hash, salt } = await hashSecret(pinBaru);
  await Promise.all([
    ctx.db
      .from('users')
      .update({ pin_hash: hash, salt, wajib_ganti_pin: true, gagal_login: 0, kunci_sampai: null })
      .eq('tenant_id', ctx.tenant.id)
      .eq('id', id),
    ctx.db.from('sesi').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('user_id', id)
  ]);

  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'user_reset_pin', 'USER', id, { username: target.username });
  return { pesan: `PIN untuk ${target.username} berhasil direset.` };
}
