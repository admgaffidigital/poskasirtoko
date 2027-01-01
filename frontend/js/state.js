/**
 * state.js — State Global & Penyimpanan Lokal Multi-Tenant SaaS
 * Mengelola sesi pengguna, paket tenant (Basic/Trial Pro/Bisnis Pro), keranjang aktif, dan pengaturan lokal
 */

import { getTenantStorage } from './config.js';

const STORAGE_KEYS = {
  TOKEN: 'pos_token',
  USER: 'pos_user',
  TENANT: 'pos_tenant_info',
  CART: 'pos_active_cart',
  PENGATURAN: 'pos_pengaturan',
  TOKO: 'pos_toko'
};

class Store {
  constructor() {
    this.listeners = new Map();

    this.state = {
      token: this.load(STORAGE_KEYS.TOKEN, ''),
      user: this.load(STORAGE_KEYS.USER, null),
      tenant: this.load(STORAGE_KEYS.TENANT, null),
      cart: this.load(STORAGE_KEYS.CART, []),
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      pengaturan: this.load(STORAGE_KEYS.PENGATURAN, null),
      toko: this.load(STORAGE_KEYS.TOKO, {
        nama: 'GAFFI DIGITAL POS',
        alamat: '',
        hp: '',
        logo: '',
        nota_footer: ''
      })
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.set('isOnline', true);
      });
      window.addEventListener('offline', () => {
        this.set('isOnline', false);
      });
    }
  }

  load(key, fallback) {
    try {
      const st = getTenantStorage();
      const val = st ? st.getItem(key) : null;
      if (val === null || val === undefined) return fallback;
      try {
        return JSON.parse(val);
      } catch {
        return val;
      }
    } catch {
      return fallback;
    }
  }

  save(key, val) {
    try {
      const st = getTenantStorage();
      if (!st) return;
      if (val === null || val === undefined) {
        st.removeItem(key);
      } else if (typeof val === 'string') {
        st.setItem(key, val);
      } else {
        st.setItem(key, JSON.stringify(val));
      }
    } catch (e) {
      console.warn('Gagal menyimpan state:', e);
    }
  }

  getState() {
    return this.state;
  }

  get(key) {
    return this.state[key];
  }

  set(key, val) {
    this.state[key] = val;

    if (key === 'token') this.save(STORAGE_KEYS.TOKEN, val);
    if (key === 'user') this.save(STORAGE_KEYS.USER, val);
    if (key === 'tenant') this.save(STORAGE_KEYS.TENANT, val);
    if (key === 'cart') this.save(STORAGE_KEYS.CART, val);
    if (key === 'pengaturan') this.save(STORAGE_KEYS.PENGATURAN, val);
    if (key === 'toko') this.save(STORAGE_KEYS.TOKO, val);

    if (this.listeners.has(key)) {
      this.listeners.get(key).forEach((fn) => fn(val));
    }
  }

  getTenant() {
    return this.state.tenant || null;
  }

  isPro() {
    const t = this.state.tenant;
    if (!t) return true; // default sebelum login agar UI tidak false-lock
    return Boolean(t.is_pro);
  }

  getNamaToko() {
    return this.state.toko?.nama || this.state.pengaturan?.toko_nama || this.state.tenant?.nama_toko || 'GAFFI DIGITAL POS';
  }

  getLogoToko() {
    return String(this.state.toko?.logo || this.state.pengaturan?.toko_logo_url || '').trim();
  }

  /**
   * Ambil URL logo untuk cetak dokumen ('dokumen' = A4/A5/Katalog/Faktur, 'thermal' = Struk 58/80mm).
   * Mematuhi saklar Pengaturan Logo Cetak (Cloud Pengaturan + preferensi lokal perangkat).
   */
  getLogoCetak(jenis = 'dokumen') {
    const logo = this.getLogoToko();
    if (!logo) return '';
    const cfg = this.state.pengaturan || {};
    let cal = null;
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('pos_thermal_web_cal_v1') : null;
      if (raw) cal = JSON.parse(raw);
    } catch (_) { }

    if (jenis === 'thermal') {
      if (cal && typeof cal.cetakLogoThermal === 'boolean') return cal.cetakLogoThermal ? logo : '';
      if (typeof cfg.printer_cetak_logo_thermal === 'boolean') return cfg.printer_cetak_logo_thermal ? logo : '';
      return logo;
    }
    if (cal && typeof cal.cetakLogoDokumen === 'boolean') return cal.cetakLogoDokumen ? logo : '';
    if (typeof cfg.printer_cetak_logo_dokumen === 'boolean') return cfg.printer_cetak_logo_dokumen ? logo : '';
    return logo;
  }

  setToko(toko) {
    const logoVal = (toko && toko.logo !== undefined)
      ? String(toko.logo || '').trim()
      : String(this.state.pengaturan?.toko_logo_url || this.state.toko?.logo || '').trim();
    const tokoBersih = {
      nama: (toko && toko.nama) ? String(toko.nama).trim() : (this.state.pengaturan?.toko_nama || this.state.tenant?.nama_toko || 'GAFFI DIGITAL POS'),
      alamat: (toko && toko.alamat) ? String(toko.alamat).trim() : (this.state.pengaturan?.toko_alamat || ''),
      hp: (toko && toko.hp) ? String(toko.hp).trim() : (this.state.pengaturan?.toko_hp || ''),
      logo: logoVal,
      nota_footer: (toko && toko.nota_footer) ? String(toko.nota_footer).trim() : (this.state.pengaturan?.nota_footer || '')
    };
    this.set('toko', tokoBersih);
  }

  subscribe(key, callback) {
    if (!this.listeners.has(key)) {
      this.listeners.set(key, new Set());
    }
    this.listeners.get(key).add(callback);
    return () => this.listeners.get(key).delete(callback);
  }

  setUserSession(token, user, tenant = null) {
    this.set('token', token);
    this.set('user', user);
    if (tenant) this.set('tenant', tenant);
  }

  clearUserSession() {
    this.set('token', '');
    this.set('user', null);
  }

  resetTenantContext() {
    this.set('token', '');
    this.set('user', null);
    this.set('tenant', null);
    this.set('cart', []);
    this.set('pengaturan', null);
    this.set('toko', {
      nama: 'GAFFI POS Digital',
      alamat: '',
      hp: '',
      logo: '',
      nota_footer: ''
    });
    try {
      const st = getTenantStorage();
      if (st) {
        st.removeItem(STORAGE_KEYS.PENGATURAN);
        st.removeItem(STORAGE_KEYS.TOKO);
        st.removeItem(STORAGE_KEYS.TENANT);
        st.removeItem(STORAGE_KEYS.CART);
        st.removeItem('pos_last_receipt');
        st.removeItem('pos_katalog_pdf_presets_v1');
      }
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('pos_pricetag_preselect');
      }
    } catch (_) { }
  }

  setCart(items) {
    this.set('cart', items);
  }

  clearCart() {
    this.set('cart', []);
  }
}

export const store = new Store();
