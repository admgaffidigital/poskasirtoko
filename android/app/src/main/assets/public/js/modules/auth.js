/**
 * auth.js — Modul Autentikasi Front End (Login, Logout, Ganti PIN)
 * Sesuai aturan README bagian 6.1 & 11:
 * - Username + 6 digit PIN
 * - Sesi token 6 jam di state & localStorage
 * - Kunci login setelah 5x gagal
 * - Wajib ganti PIN saat login pertama / setelah reset
 */

import { apiCall } from '../api.js';
import { store } from '../state.js';
import { ICONS, showToast, showModal, showConfirm } from '../utils/ui.js';
import { $ } from '../utils/dom.js';
import { escapeHtml } from '../utils/format.js';
import {
  ambilKodeTokoAktif,
  ambilStatusLisensiAktif,
  ambilInfoTenantLokal,
  ambilRiwayatKodeToko,
  aktivasiKodeToko,
  bukaModalAktivasiKodeToko
} from '../utils/lisensi.js';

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
    try { modalLoginRef.close(); } catch (e) { }
    modalLoginRef = null;
  }
  if (modalGantiPinRef) {
    try { modalGantiPinRef.close(); } catch (e) { }
    modalGantiPinRef = null;
  }
}

/**
 * Periksa apakah pengguna sudah login.
 * Jika belum, tampilkan modal login secara otomatis.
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
 * Tampilkan modal login dengan form username & PIN 6 digit
 */
export function tampilkanModalLogin(onSuccess) {
  if (modalLoginRef) return;

  const kodeTokoAktif = ambilKodeTokoAktif();
  const statusLis = ambilStatusLisensiAktif();
  const infoTenant = ambilInfoTenantLokal();
  const namaTokoState = store.getNamaToko ? store.getNamaToko() : 'POS Toko';
  const namaTokoLis = statusLis?.nama_toko || infoTenant?.nama_toko || '';
  const namaToko = kodeTokoAktif
    ? ((namaTokoState && namaTokoState !== 'POS Toko') ? namaTokoState : (namaTokoLis || kodeTokoAktif))
    : namaTokoState;
  const isDemoTenant = kodeTokoAktif === 'TB-AKUNDEMO' || kodeTokoAktif.startsWith('TB-DEMO');
  const riwayatKlien = !kodeTokoAktif ? ambilRiwayatKodeToko() : [];

  const logoToko = store.getLogoToko ? store.getLogoToko() : '';
  const logoHtml = logoToko
    ? `<div class="brand-logo" style="margin: 0 auto var(--sp-2); width: 56px; height: 56px; background: var(--surface); border: 1px solid var(--border); padding: 4px; overflow: hidden;">
          <img src="${escapeHtml(logoToko)}" alt="${escapeHtml(namaToko)}" style="width: 100%; height: 100%; object-fit: contain; display: block;">
        </div>`
    : `<div class="brand-logo" style="margin: 0 auto var(--sp-2); width: 48px; height: 48px;">
          ${ICONS.store}
        </div>`;

  const bannerModeHtml = kodeTokoAktif
    ? `<div class="row-between" style="background: var(--primary-soft); border: 1px solid var(--primary); border-radius: var(--radius-md); padding: 8px 12px; gap: var(--sp-2);">
         <div class="stack" style="gap: 2px; min-width: 0;">
           <span class="text-2xs fw-bold uppercase" style="color: var(--primary); letter-spacing: 0.04em;">
             ${isDemoTenant ? 'Mode Demo Terisolasi' : 'Login Akun Klien Terhubung'}
           </span>
           <span class="text-xs fw-bold mono" style="color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
             ${escapeHtml(kodeTokoAktif)}${namaToko && namaToko !== kodeTokoAktif ? ` • ${escapeHtml(namaToko)}` : ''}
           </span>
         </div>
         <button type="button" class="btn btn-secondary btn-xs" id="btn-login-aktivasi-kode" style="flex-shrink: 0;">
           Ganti Toko
         </button>
       </div>`
    : `<div class="stack" style="background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-md); padding: 10px 12px; gap: 8px;">
         <div class="row-between" style="gap: var(--sp-2);">
           <div class="stack" style="gap: 2px; min-width: 0;">
             <span class="text-2xs fw-bold uppercase text-muted" style="letter-spacing: 0.04em;">Mode Aktif: Toko Utama</span>
             <span class="text-xs text-muted">Anda pelanggan langganan? Masuk langsung ke toko Anda:</span>
           </div>
         </div>
         <button type="button" class="btn btn-outline-primary btn-sm btn-block" id="btn-login-aktivasi-kode">
           ${ICONS.store}
           <span>Masuk Akun Klien (Masukkan Kode Toko)</span>
         </button>
         ${riwayatKlien.length > 0 ? `
           <div class="row" style="gap: 6px; flex-wrap: wrap;">
             ${riwayatKlien.map((r) => `
               <button type="button" class="btn btn-secondary btn-xs btn-login-quick-klien" data-kode="${escapeHtml(r.kode_toko)}">
                 <span>Lanjut: <strong class="mono">${escapeHtml(r.kode_toko)}</strong></span>
               </button>
             `).join('')}
           </div>
         ` : ''}
       </div>`;

  const formHtml = `
    <form id="form-login" class="stack" autocomplete="off">
      ${bannerModeHtml}

      <div class="text-center" style="margin-top: var(--sp-1); margin-bottom: var(--sp-1);">
        ${logoHtml}
        <h3>Masuk ke ${escapeHtml(namaToko)}</h3>
        <p class="text-xs text-muted">Masukkan username dan PIN 6 digit ${kodeTokoAktif ? `toko ${escapeHtml(kodeTokoAktif)}` : 'Anda'}</p>
      </div>

      <div class="field">
        <label class="field-label" for="login-username">Username <span class="wajib">*</span></label>
        <div class="input-group">
          <span class="input-icon">${ICONS.users}</span>
          <input type="text" class="input" id="login-username" placeholder="Contoh: owner" required data-autofocus>
        </div>
      </div>

      <div class="field">
        <label class="field-label" for="login-pin">PIN Kasir (6 Digit) <span class="wajib">*</span></label>
        <div class="input-group">
          <span class="input-icon">${ICONS.userCheck}</span>
          <input type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" class="input tabular" id="login-pin" placeholder="••••••" required>
        </div>
        <div class="field-hint">PIN berupa 6 angka rahasia akun Anda.</div>
      </div>

      <button type="submit" class="btn btn-primary btn-block btn-lg" id="btn-submit-login" style="margin-top: var(--sp-2)">
        <span>Masuk ke Sistem</span>
      </button>
    </form>
  `;

  modalLoginRef = showModal({
    title: kodeTokoAktif ? `Login Klien — ${kodeTokoAktif}` : 'Login Pengguna (Toko Utama)',
    body: formHtml,
    closeOnOverlay: false,
    closable: false,
    onClose: () => {
      modalLoginRef = null;
    }
  });

  modalLoginRef.el.querySelector('#btn-login-aktivasi-kode')?.addEventListener('click', () => {
    bukaModalAktivasiKodeToko(() => {
      window.location.reload();
    });
  });

  modalLoginRef.el.querySelectorAll('.btn-login-quick-klien').forEach((btnQuick) => {
    btnQuick.addEventListener('click', async () => {
      const kodeDipilih = btnQuick.getAttribute('data-kode') || '';
      if (!kodeDipilih) return;
      btnQuick.disabled = true;
      btnQuick.setAttribute('aria-busy', 'true');
      try {
        await aktivasiKodeToko(kodeDipilih);
        window.location.reload();
      } catch (err) {
        showToast(err.message || 'Gagal menghubungkan ke toko klien.', 'error', 4000);
        btnQuick.disabled = false;
        btnQuick.removeAttribute('aria-busy');
      }
    });
  });

  const form = $('#form-login', modalLoginRef.el);
  const btnSubmit = $('#btn-submit-login', modalLoginRef.el);

  // Sembunyikan tombol close bawaan modal agar wajib login
  const btnClose = modalLoginRef.el.querySelector('.btn-close-modal');
  if (btnClose) btnClose.style.display = 'none';

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = $('#login-username', form).value.trim();
    const pin = $('#login-pin', form).value.trim();

    if (!username) {
      showToast('Username wajib diisi.', 'warning');
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      showToast('PIN harus berupa 6 angka.', 'warning');
      return;
    }

    btnSubmit.setAttribute('aria-busy', 'true');
    btnSubmit.disabled = true;

    try {
      const res = await apiCall('auth.login', { username, pin });
      store.setUserSession(res.token, res.user);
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
      showToast(err.message, 'error', 4500);
      const inputPin = $('#login-pin', form);
      if (inputPin) {
        inputPin.value = '';
        inputPin.focus();
      }
    } finally {
      btnSubmit.removeAttribute('aria-busy');
      btnSubmit.disabled = false;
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
            Keluar & Masuk Ulang (Logout)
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

      // Jika token sesi sudah kedaluwarsa atau tidak valid, kembalikan ke modal login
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
  } catch (e) {
    // Abaikan jika token sudah tidak aktif di server
  }

  store.clearUserSession();
  showToast('Anda telah logout.', 'info');
  tampilkanModalLogin(() => {
    navigasiAman('#/pos');
  });
}

