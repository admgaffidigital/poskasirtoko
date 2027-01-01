/**
 * auth.js — Modul Autentikasi & Pendaftaran Usaha Mandiri SaaS GAFFI POS Digital
 * Seragam untuk semua toko (tanpa pembedaan Toko Utama / Demo / Klien):
 * - Tab 1: Masuk Toko (Kode Toko + Username + PIN 6 Digit)
 * - Tab 2: Daftar Usaha Gratis (Paket Basic Gratis, atau masukkan Kode Promo Sales Offline untuk Trial Bisnis Pro 3 Bulan)
 */

import { apiCall, saasCall, invalidateApiCache } from '../api.js';
import { store } from '../state.js';
import { ICONS, showToast, showModal, showConfirm } from '../utils/ui.js';
import { $ } from '../utils/dom.js';
import { escapeHtml } from '../utils/format.js';
import {
  ambilKodeTokoAktif,
  ambilRiwayatKodeToko,
  normalisasiKodeToko,
  simpanTenantAktifDariLogin,
  tampilkanLayarKunciLisensi,
  bukaModalUpgradePro
} from '../utils/lisensi.js';
import { bukaModalLegal } from '../utils/legal.js';

function navigasiAman(path) {
  if (typeof window !== 'undefined' && typeof window.__posNavigate === 'function') {
    window.__posNavigate(path);
  } else {
    window.location.hash = path;
  }
}

let modalLoginRef = null;
let modalGantiPinRef = null;

/**
 * Tutup semua modal login / ganti PIN jika terbuka
 */
export function tutupModalAuth() {
  if (modalLoginRef) {
    try { modalLoginRef.close(); } catch (_) { }
    modalLoginRef = null;
  }
  if (modalGantiPinRef) {
    try { modalGantiPinRef.close(); } catch (_) { }
    modalGantiPinRef = null;
  }
}

/**
 * Periksa apakah pengguna sudah login.
 * Jika belum, tampilkan modal login/pendaftaran secara otomatis.
 */
export function pastikanLogin(onSuccess) {
  const token = store.get('token');
  const user = store.get('user');

  if (token && user) {
    if (user.wajib_ganti_pin) {
      tampilkanDialogWajibGantiPin(token, onSuccess);
      return false;
    }
    if (onSuccess) {
      onSuccess(user);
    }
    return true;
  }

  tampilkanModalLogin(onSuccess);
  return false;
}

/**
 * Modal Sambutan setelah Pendaftaran Usaha Baru berhasil — menampilkan Kode Toko unik (TB-XXXXXX)
 */
function tampilkanModalSambutanDaftar(res, onLanjut) {
  const tenant = res?.tenant || {};
  const kodeToko = tenant.kode_toko || '';
  const isTrial = Boolean(tenant.is_trial);
  const labelPaket = tenant.label_paket || (isTrial ? 'Trial Bisnis Pro (3 Bulan)' : 'Paket Basic (Gratis)');

  const modalWelcome = showModal({
    title: 'Usaha Anda Siap Digunakan',
    variant: 'auth',
    size: 'md',
    closeOnOverlay: false,
    closable: false,
    body: `
      <div class="stack" style="gap: var(--sp-3); text-align: center;">
        <div style="margin: 0 auto; width: 52px; height: 52px; border-radius: var(--radius-full); background: var(--success-soft); color: var(--success); display: grid; place-items: center;">
          ${ICONS.checkCircle}
        </div>
        <div>
          <h3>Selamat Datang, ${escapeHtml(tenant.nama_toko || 'Usaha Baru')}!</h3>
          <p class="text-xs text-muted" style="margin-top: 4px;">Catat atau simpan <strong>Kode Toko</strong> di bawah ini untuk login di HP, Tablet, atau PC kasir lainnya.</p>
        </div>

        <div class="card card-body" style="background: var(--surface-2); border: 1.5px solid var(--primary); padding: var(--sp-4);">
          <div class="text-2xs uppercase fw-bold text-muted" style="letter-spacing: 0.06em;">Kode Toko Resmi Anda</div>
          <div class="mono fw-bold" style="font-size: var(--fs-3xl); color: var(--primary); letter-spacing: 0.08em; margin: 6px 0;">
            ${escapeHtml(kodeToko)}
          </div>
          <div class="row" style="justify-content: center; gap: 6px; margin-top: 4px;">
            <span class="badge ${isTrial ? 'badge-success' : 'badge-info'}">${escapeHtml(labelPaket)}</span>
            ${tenant.plan_expires_at ? `<span class="badge badge-secondary mono">s/d ${escapeHtml(String(tenant.plan_expires_at).slice(0, 10))}</span>` : ''}
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-salin-kode-baru" style="margin-top: var(--sp-3);">
            ${ICONS.copy}
            <span>Salin Kode Toko</span>
          </button>
        </div>

        <button type="button" class="btn btn-primary btn-block btn-lg" id="btn-mulai-pakai-pos">
          ${ICONS.arrowRight}
          <span>Mulai Gunakan Aplikasi POS</span>
        </button>
      </div>
    `
  });

  const btnClose = modalWelcome.el.querySelector('.btn-close-modal');
  if (btnClose) btnClose.style.display = 'none';

  modalWelcome.el.querySelector('#btn-salin-kode-baru')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(kodeToko);
      showToast(`Kode Toko ${kodeToko} berhasil disalin!`, 'success', 2500);
    } catch (_) {
      showToast(`Kode Toko Anda: ${kodeToko}`, 'info', 4000);
    }
  });

  modalWelcome.el.querySelector('#btn-mulai-pakai-pos')?.addEventListener('click', () => {
    modalWelcome.close();
    if (typeof onLanjut === 'function') onLanjut();
  });
}

/**
 * Tampilkan modal Login / Daftar Usaha Gratis (Unified SaaS)
 */
export function tampilkanModalLogin(onSuccess, opsi = {}) {
  if (modalLoginRef) return;

  const kodeTokoAktif = ambilKodeTokoAktif();
  const riwayatToko = ambilRiwayatKodeToko();
  const tabAwal = opsi.tab === 'daftar' ? 'daftar' : 'masuk';

  const bodyHtml = `
    <div class="stack" style="gap: var(--sp-3);">
      <div class="text-center">
        <div id="auth-brand-logo" style="margin: 0 auto var(--sp-2); width: 52px; height: 52px; border-radius: var(--radius-lg); background: var(--surface-2); border: 1.5px solid var(--border); padding: 6px; display: grid; place-items: center; user-select: none; overflow: hidden;">
          <img src="/assets/icon-192.png" alt="GAFFI DIGITAL POS" style="width: 100%; height: 100%; object-fit: contain; display: block;">
        </div>
        <h3 style="margin: 0;">GAFFI DIGITAL POS</h3>
        <p class="text-xs text-muted" style="margin-top: 2px;">Sistem Kasir &amp; Inventori Cloud Toko Bahan Bangunan &amp; Ritel</p>
      </div>

      <div class="segmented" role="tablist" style="display: grid; grid-template-columns: 1fr 1fr; padding: 4px; gap: 4px; background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-md);">
        <button type="button" class="btn btn-sm ${tabAwal === 'masuk' ? 'btn-primary' : 'btn-ghost'}" id="tab-auth-masuk" role="tab" aria-selected="${tabAwal === 'masuk'}">
          Masuk Toko
        </button>
        <button type="button" class="btn btn-sm ${tabAwal === 'daftar' ? 'btn-primary' : 'btn-ghost'}" id="tab-auth-daftar" role="tab" aria-selected="${tabAwal === 'daftar'}">
          Daftar Usaha Gratis
        </button>
      </div>

      <!-- TAB 1: MASUK TOKO -->
      <form id="form-login" class="stack" style="gap: var(--sp-3); display: ${tabAwal === 'masuk' ? 'flex' : 'none'};" autocomplete="off">
        <div class="field" style="margin-bottom: 0;">
          <label class="field-label" for="login-kode-toko">Kode Toko <span class="wajib">*</span></label>
          <div class="input-group">
            <span class="input-icon">${ICONS.store}</span>
            <input type="text" class="input mono uppercase" id="login-kode-toko" placeholder="Contoh: TB-A1B2C3" value="${escapeHtml(kodeTokoAktif)}" required autocomplete="off" ${!kodeTokoAktif ? 'data-autofocus' : ''}>
          </div>
          ${riwayatToko.length > 0 ? `
            <div class="row" style="gap: 6px; flex-wrap: wrap; margin-top: 6px;">
              ${riwayatToko.map((r) => `
                <button type="button" class="btn btn-secondary btn-xs btn-auth-quick-kode" data-kode="${escapeHtml(r.kode_toko)}">
                  <span class="mono fw-bold" style="color: var(--primary);">${escapeHtml(r.kode_toko)}</span>
                  ${r.nama_toko && r.nama_toko !== r.kode_toko ? `<span>• ${escapeHtml(r.nama_toko)}</span>` : ''}
                </button>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <div class="field" style="margin-bottom: 0;">
          <label class="field-label" for="login-username">Username <span class="wajib">*</span></label>
          <div class="input-group">
            <span class="input-icon">${ICONS.user}</span>
            <input type="text" class="input" id="login-username" placeholder="Contoh: owner" required ${kodeTokoAktif ? 'data-autofocus' : ''}>
          </div>
        </div>

        <div class="field" style="margin-bottom: 0;">
          <label class="field-label" for="login-pin">PIN 6 Digit <span class="wajib">*</span></label>
          <div class="input-group">
            <span class="input-icon">${ICONS.lock}</span>
            <input type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" class="input tabular" id="login-pin" placeholder="••••••" required>
          </div>
        </div>

        <button type="submit" class="btn btn-primary btn-block btn-lg" id="btn-submit-login">
          <span>Masuk ke Sistem</span>
        </button>

        <div class="text-center text-xs text-muted">
          Belum punya Kode Toko?
          <button type="button" class="btn btn-ghost btn-xs text-primary" id="btn-ke-tab-daftar">Daftar usaha baru gratis sekarang</button>
        </div>
      </form>

      <!-- TAB 2: DAFTAR USAHA GRATIS -->
      <form id="form-daftar-toko" class="stack" style="gap: var(--sp-2); display: ${tabAwal === 'daftar' ? 'flex' : 'none'};" autocomplete="off">
        <div class="field" style="margin-bottom: 0;">
          <label class="field-label" for="reg-nama-toko">Nama Toko / Usaha <span class="wajib">*</span></label>
          <input type="text" class="input" id="reg-nama-toko" placeholder="Contoh: TB. Berkah Bangunan" required>
        </div>

        <div class="grid-2" style="gap: var(--sp-2);">
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="reg-pemilik-nama">Nama Pemilik <span class="wajib">*</span></label>
            <input type="text" class="input" id="reg-pemilik-nama" placeholder="Nama lengkap" required>
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="reg-pemilik-hp">No. WhatsApp / HP</label>
            <input type="tel" class="input mono" id="reg-pemilik-hp" placeholder="0812xxxxxxxx">
          </div>
        </div>

        <div class="field" style="margin-bottom: 0;">
          <label class="field-label" for="reg-alamat">Alamat Toko (Opsional)</label>
          <input type="text" class="input" id="reg-alamat" placeholder="Jl. Raya, Kecamatan, Kota">
        </div>

        <div class="grid-3" style="gap: var(--sp-2);">
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="reg-username">Username <span class="wajib">*</span></label>
            <input type="text" class="input mono" id="reg-username" value="owner" placeholder="owner" required>
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="reg-pin">PIN 6 Digit <span class="wajib">*</span></label>
            <input type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" class="input tabular" id="reg-pin" placeholder="123456" required>
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="reg-pin-konfirm">Ulangi PIN <span class="wajib">*</span></label>
            <input type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" class="input tabular" id="reg-pin-konfirm" placeholder="123456" required>
          </div>
        </div>

        <div class="card card-body" style="background: var(--primary-soft); border: 1px solid var(--primary); padding: var(--sp-3);">
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="reg-kode-promo">Kode Promo Sales Offline (Opsional)</label>
            <div class="input-group">
              <span class="input-icon">${ICONS.sparkles}</span>
              <input type="text" class="input mono uppercase" id="reg-kode-promo" placeholder="Kosongkan jika Basic, atau isi kode sales (cth: PRO3BLN)">
            </div>
            <div class="field-hint">Kosong = <strong>Paket Basic Gratis selamanya</strong>. Isi kode sales kunjungan toko untuk langsung aktif <strong>Trial Bisnis Pro 3 Bulan (90 Hari) GRATIS</strong>.</div>
          </div>
        </div>

        <button type="submit" class="btn btn-primary btn-block btn-lg" id="btn-submit-daftar" style="margin-top: var(--sp-1);">
          ${ICONS.check}
          <span>Buat Toko &amp; Mulai Gratis</span>
        </button>

        <div class="text-center text-2xs text-muted" style="line-height: 1.5;">
          Dengan mendaftar, Anda menyetujui
          <button type="button" class="legal-inline-link" data-open-legal="syarat">Syarat &amp; Ketentuan</button>
          serta
          <button type="button" class="legal-inline-link" data-open-legal="privasi">Kebijakan Privasi</button>
          GAFFI DIGITAL POS.
        </div>
      </form>

      <div class="auth-legal-bar">
        <button type="button" class="legal-inline-link" data-open-legal="tentang">Tentang Aplikasi</button>
        <span aria-hidden="true">•</span>
        <button type="button" class="legal-inline-link" data-open-legal="syarat">Syarat &amp; Ketentuan</button>
        <span aria-hidden="true">•</span>
        <button type="button" class="legal-inline-link" data-open-legal="privasi">Kebijakan Privasi</button>
      </div>

      ${!(typeof window !== 'undefined' && window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) ? `
        <div class="text-center" style="padding-top: var(--sp-2); border-top: 1px solid var(--border);">
          <a href="/" class="btn btn-ghost btn-xs text-muted" style="text-decoration: none; display: inline-flex; align-items: center; gap: 6px;">
            ${ICONS.chevronLeft}
            <span>Kembali ke Beranda &amp; Info Paket / Add-On</span>
          </a>
        </div>
      ` : ''}
    </div>
  `;

  modalLoginRef = showModal({
    title: 'Masuk / Daftar Usaha',
    variant: 'auth',
    hideHeader: true,
    size: 'md',
    body: bodyHtml,
    closeOnOverlay: false,
    closable: false,
    onClose: () => {
      modalLoginRef = null;
    }
  });

  const btnClose = modalLoginRef.el.querySelector('.btn-close-modal');
  if (btnClose) btnClose.style.display = 'none';

  const tabMasukBtn = $('#tab-auth-masuk', modalLoginRef.el);
  const tabDaftarBtn = $('#tab-auth-daftar', modalLoginRef.el);
  const formLogin = $('#form-login', modalLoginRef.el);
  const formDaftar = $('#form-daftar-toko', modalLoginRef.el);

  const switchAuthTab = (mode) => {
    const isMasuk = mode === 'masuk';
    if (formLogin) formLogin.style.display = isMasuk ? 'flex' : 'none';
    if (formDaftar) formDaftar.style.display = isMasuk ? 'none' : 'flex';
    if (tabMasukBtn) {
      tabMasukBtn.className = `btn btn-sm ${isMasuk ? 'btn-primary' : 'btn-ghost'}`;
      tabMasukBtn.setAttribute('aria-selected', String(isMasuk));
    }
    if (tabDaftarBtn) {
      tabDaftarBtn.className = `btn btn-sm ${!isMasuk ? 'btn-primary' : 'btn-ghost'}`;
      tabDaftarBtn.setAttribute('aria-selected', String(!isMasuk));
    }
  };

  tabMasukBtn?.addEventListener('click', () => switchAuthTab('masuk'));
  tabDaftarBtn?.addEventListener('click', () => switchAuthTab('daftar'));
  modalLoginRef.el.querySelector('#btn-ke-tab-daftar')?.addEventListener('click', () => switchAuthTab('daftar'));
  modalLoginRef.el.querySelectorAll('[data-open-legal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-open-legal') || 'tentang';
      bukaModalLegal(targetTab);
    });
  });

  // Otomatis buka tab Daftar Usaha Gratis jika datang dari tombol "Daftar Gratis" Landing Page (/app?tab=daftar)
  try {
    const spAuth = new URLSearchParams(window.location.search || '');
    if (String(spAuth.get('tab') || '').toLowerCase() === 'daftar') {
      switchAuthTab('daftar');
    }
  } catch (_) { }

  modalLoginRef.el.querySelectorAll('.btn-auth-quick-kode').forEach((btnQuick) => {
    btnQuick.addEventListener('click', () => {
      const inp = $('#login-kode-toko', modalLoginRef.el);
      if (inp) {
        inp.value = btnQuick.getAttribute('data-kode') || '';
        $('#login-username', modalLoginRef.el)?.focus();
      }
    });
  });

  // Pintu rahasia khusus Developer (tidak tampil di UI pelanggan): ketuk logo 5x cepat dalam 2,5 detik
  let devTapCount = 0;
  let devTapTimer = null;
  modalLoginRef.el.querySelector('#auth-brand-logo')?.addEventListener('click', () => {
    devTapCount += 1;
    clearTimeout(devTapTimer);
    if (devTapCount >= 5) {
      devTapCount = 0;
      const m = modalLoginRef;
      modalLoginRef = null;
      m?.close();
      navigasiAman('#/lisensi-admin');
      return;
    }
    devTapTimer = setTimeout(() => { devTapCount = 0; }, 2500);
  });

  // Handler Submit Login
  const btnSubmitLogin = $('#btn-submit-login', modalLoginRef.el);
  formLogin?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const kodeToko = normalisasiKodeToko($('#login-kode-toko', formLogin)?.value || '');
    const username = ($('#login-username', formLogin)?.value || '').trim();
    const pin = ($('#login-pin', formLogin)?.value || '').trim();

    if (!kodeToko || kodeToko.length < 3) {
      showToast('Kode Toko wajib diisi (contoh: TB-A1B2C3).', 'warning');
      $('#login-kode-toko', formLogin)?.focus();
      return;
    }
    if (!username) {
      showToast('Username wajib diisi.', 'warning');
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      showToast('PIN harus berupa 6 angka.', 'warning');
      return;
    }

    btnSubmitLogin.setAttribute('aria-busy', 'true');
    btnSubmitLogin.disabled = true;

    try {
      const prevKode = ambilKodeTokoAktif();
      const res = await apiCall('auth.login', { kode_toko: kodeToko, username, pin });

      if (prevKode && prevKode !== kodeToko) {
        store.resetTenantContext();
        await invalidateApiCache();
      }

      if (res.tenant) {
        simpanTenantAktifDariLogin(res.tenant);
      }
      store.setUserSession(res.token, res.user, res.tenant || null);
      if (res.pengaturan) store.set('pengaturan', res.pengaturan);
      if (res.toko) store.setToko(res.toko);

      showToast(`Selamat datang, ${res.user.nama || res.user.username}!`, 'success');

      const modalToClose = modalLoginRef;
      modalLoginRef = null;
      modalToClose.close();

      if (res.user.wajib_ganti_pin) {
        tampilkanDialogWajibGantiPin(res.token, onSuccess);
      } else if (onSuccess) {
        onSuccess(res.user);
      }
    } catch (err) {
      if (err?.code === 'TENANT_INACTIVE') {
        const modalToClose = modalLoginRef;
        modalLoginRef = null;
        modalToClose?.close();
        tampilkanLayarKunciLisensi({
          mode: 'tenant',
          kode_toko: kodeToko,
          nama_toko: kodeToko,
          fase: err?.detail?.status === 'suspended' ? 'suspend' : 'nonaktif',
          diizinkan: false,
          pesan: err.message
        }, () => window.location.reload());
        return;
      }
      if (err?.code === 'PLAN_REQUIRED') {
        bukaModalUpgradePro(err.message, err.detail);
      } else {
        showToast(err.message || 'Gagal login. Periksa Kode Toko, Username, dan PIN.', 'error', 4500);
      }
      const inputPin = $('#login-pin', formLogin);
      if (inputPin) {
        inputPin.value = '';
        inputPin.focus();
      }
    } finally {
      btnSubmitLogin.removeAttribute('aria-busy');
      btnSubmitLogin.disabled = false;
    }
  });

  // Handler Submit Daftar Usaha Baru Gratis
  const btnSubmitDaftar = $('#btn-submit-daftar', modalLoginRef.el);
  formDaftar?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const namaToko = ($('#reg-nama-toko', formDaftar)?.value || '').trim();
    const pemilikNama = ($('#reg-pemilik-nama', formDaftar)?.value || '').trim();
    const pemilikHp = ($('#reg-pemilik-hp', formDaftar)?.value || '').trim();
    const alamat = ($('#reg-alamat', formDaftar)?.value || '').trim();
    const username = ($('#reg-username', formDaftar)?.value || '').trim().toLowerCase();
    const pin = ($('#reg-pin', formDaftar)?.value || '').trim();
    const pinKonfirm = ($('#reg-pin-konfirm', formDaftar)?.value || '').trim();
    const kodePromo = ($('#reg-kode-promo', formDaftar)?.value || '').trim().toUpperCase();

    if (namaToko.length < 2) {
      showToast('Nama Toko / Usaha minimal 2 karakter.', 'warning');
      return;
    }
    if (pemilikNama.length < 2) {
      showToast('Nama Pemilik wajib diisi.', 'warning');
      return;
    }
    if (username.length < 3) {
      showToast('Username Owner minimal 3 karakter.', 'warning');
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      showToast('PIN Owner harus tepat 6 digit angka.', 'warning');
      return;
    }
    if (pin !== pinKonfirm) {
      showToast('Konfirmasi PIN tidak cocok.', 'warning');
      return;
    }

    btnSubmitDaftar.setAttribute('aria-busy', 'true');
    btnSubmitDaftar.disabled = true;

    try {
      const res = await saasCall('saas.daftarToko', {
        nama_toko: namaToko,
        pemilik_nama: pemilikNama,
        pemilik_hp: pemilikHp,
        alamat,
        username,
        pin,
        kode_promo: kodePromo
      });

      store.resetTenantContext();
      await invalidateApiCache();

      if (res.tenant) {
        simpanTenantAktifDariLogin(res.tenant);
      }
      store.setUserSession(res.token, res.user, res.tenant || null);
      store.setToko({ nama: namaToko, alamat, hp: pemilikHp, logo: '' });

      const modalToClose = modalLoginRef;
      modalLoginRef = null;
      modalToClose.close();

      tampilkanModalSambutanDaftar(res, () => {
        if (onSuccess) onSuccess(res.user);
      });
    } catch (err) {
      showToast(err.message || 'Pendaftaran gagal. Periksa data Anda dan coba lagi.', 'error', 5000);
    } finally {
      btnSubmitDaftar.removeAttribute('aria-busy');
      btnSubmitDaftar.disabled = false;
    }
  });
}

/**
 * Tampilkan dialog wajib ganti PIN untuk akun baru atau setelah direset
 */
export function tampilkanDialogWajibGantiPin(tokenLangsung = null, onSuccess = null) {
  if (modalGantiPinRef) return;
  const isWajib = Boolean(store.get('user')?.wajib_ganti_pin);

  const modal = showModal({
    title: isWajib ? 'Wajib Ganti PIN' : 'Ganti PIN Keamanan',
    variant: isWajib ? 'auth' : 'compact',
    size: 'sm',
    closeOnOverlay: false,
    closable: !isWajib,
    onClose: () => {
      modalGantiPinRef = null;
    },
    body: `
      <form id="form-ganti-pin" class="stack">
        <div class="alert alert-warning">
          ${ICONS.alertTriangle}
          <div>
            <strong>Keamanan Akun</strong>
            <div>Akun Anda memerlukan penggantian PIN 6 digit baru sebelum dapat bertransaksi.</div>
          </div>
        </div>

        <div class="field">
          <label class="field-label" for="pin-lama">PIN Saat Ini <span class="wajib">*</span></label>
          <input type="password" inputmode="numeric" maxlength="6" class="input" id="pin-lama" placeholder="PIN saat ini" required data-autofocus>
        </div>

        <div class="field">
          <label class="field-label" for="pin-baru">PIN Baru (6 Angka) <span class="wajib">*</span></label>
          <input type="password" inputmode="numeric" maxlength="6" class="input" id="pin-baru" placeholder="6 angka baru" required>
        </div>

        <div class="field">
          <label class="field-label" for="pin-baru-konfirm">Konfirmasi PIN Baru <span class="wajib">*</span></label>
          <input type="password" inputmode="numeric" maxlength="6" class="input" id="pin-baru-konfirm" placeholder="Ulangi 6 angka baru" required>
        </div>

        <button type="submit" class="btn btn-primary btn-block" id="btn-submit-ganti-pin">
          Simpan PIN Baru
        </button>

        <div style="text-align: center; margin-top: var(--sp-2);">
          <button type="button" class="btn btn-ghost btn-sm text-danger" id="btn-batal-ganti-pin">
            Keluar &amp; Masuk Ulang (Logout)
          </button>
        </div>
      </form>
    `
  });

  modalGantiPinRef = modal;

  const btnClose = modal.el.querySelector('.btn-close-modal');
  if (btnClose && isWajib) btnClose.style.display = 'none';

  modal.el.querySelector('#btn-batal-ganti-pin')?.addEventListener('click', () => {
    store.clearUserSession();
    modalGantiPinRef = null;
    modal.close();
    tampilkanModalLogin(onSuccess || (() => {
      navigasiAman('#/pos');
    }));
  });

  const form = $('#form-ganti-pin', modal.el);
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btnSubmit = form.querySelector('button[type="submit"]');
    if (btnSubmit && btnSubmit.disabled) return;
    const pinLama = $('#pin-lama', form).value.trim();
    const pinBaru = $('#pin-baru', form).value.trim();
    const pinKonfirm = $('#pin-baru-konfirm', form).value.trim();

    if (!/^\d{6}$/.test(pinBaru)) {
      showToast('PIN baru harus berupa 6 angka.', 'warning');
      return;
    }
    if (pinBaru !== pinKonfirm) {
      showToast('Konfirmasi PIN baru tidak cocok.', 'warning');
      return;
    }

    const tokenAktif = tokenLangsung || store.get('token');
    const teksAsli = btnSubmit ? btnSubmit.textContent : '';
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.textContent = 'Menyimpan PIN...';
    }

    try {
      await apiCall('auth.gantiPin', { pin_lama: pinLama, pin_baru: pinBaru }, { token: tokenAktif });
      const user = store.get('user');
      if (user) {
        user.wajib_ganti_pin = false;
        store.set('user', user);
      }
      modalGantiPinRef = null;
      modal.close();
      showToast('PIN berhasil diganti! Selamat bekerja.', 'success');
      if (onSuccess) {
        onSuccess(user);
      } else {
        navigasiAman('#/pos');
      }
    } catch (err) {
      showToast(err.message, 'error', 4500);
      if (btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.textContent = teksAsli;
      }

      if (err.code === 'AUTH_INVALID' || err.code === 'AUTH_REQUIRED') {
        store.clearUserSession();
        modalGantiPinRef = null;
        modal.close();
        tampilkanModalLogin(onSuccess || (() => {
          navigasiAman('#/pos');
        }));
      }
    }
  });
}

/**
 * Konfirmasi dan proses logout
 */
export async function konfirmasiLogout() {
  const setuju = await showConfirm({
    title: 'Keluar dari Sistem',
    message: 'Apakah Anda yakin ingin logout? Anda harus memasukkan PIN kembali untuk masuk.',
    confirmText: 'Ya, Logout',
    cancelText: 'Batal'
  });

  if (!setuju) return;

  try {
    await apiCall('auth.logout', {});
  } catch (_) {
    // Abaikan jika token sudah tidak aktif di server
  }

  store.clearUserSession();
  showToast('Anda telah logout.', 'info');
  tampilkanModalLogin(() => {
    navigasiAman('#/pos');
  });
}
