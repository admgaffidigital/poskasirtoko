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
  normalisasiKodeToko,
  bukaModalAktivasiKodeToko,
  tampilkanLayarKunciLisensi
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
 * Tampilkan modal login:
 * - Jika perangkat terhubung ke Kode Toko Klien -> langsung tampil Login Klien (Username & PIN).
 * - Jika belum ada Kode Toko & bukan mode paksa Toko Utama -> tampil Gerbang Login Klien (Masukkan Kode Toko) dulu,
 *   agar klien baru/APK tidak langsung diarahkan ke form login Toko Utama.
 */
export function tampilkanModalLogin(onSuccess, opsi = {}) {
  if (modalLoginRef) return;

  const kodeTokoAktif = ambilKodeTokoAktif();
  let isParamUtama = false;
  try {
    const sp = new URLSearchParams(window.location.search || '');
    const tParam = String(sp.get('toko') || '').trim().toLowerCase();
    isParamUtama = tParam === 'utama' || tParam === 'default' || sp.get('utama') === '1';
  } catch (_) { }

  const tampilkanGerbangKlien = !kodeTokoAktif && !opsi.paksaFormUtama && !isParamUtama;

  if (tampilkanGerbangKlien) {
    const riwayatKlien = ambilRiwayatKodeToko();
    const gateHtml = `
      <form id="form-gerbang-kode-klien" class="stack" autocomplete="off">
        <div class="text-center" style="margin-bottom: var(--sp-1);">
          <div class="brand-logo" style="margin: 0 auto var(--sp-2); width: 52px; height: 52px;">
            ${ICONS.store}
          </div>
          <h3>Masuk ke Toko Anda</h3>
          <p class="text-xs text-muted">Masukkan Kode Toko klien Anda untuk masuk ke menu login kasir &amp; pemilik toko.</p>
        </div>

        <div class="field">
          <label class="field-label" for="inp-gerbang-kode-toko">Kode Toko Klien <span class="wajib">*</span></label>
          <div class="input-group">
            <span class="input-icon">${ICONS.store}</span>
            <input type="text" class="input mono uppercase" id="inp-gerbang-kode-toko" placeholder="Contoh: TB-BERKAH01" required autocomplete="off" data-autofocus>
          </div>
          <div class="field-hint">Perangkat akan mengingat Kode Toko Anda otomatis untuk pemakaian berikutnya.</div>
        </div>

        <button type="submit" class="btn btn-primary btn-block btn-lg" id="btn-gerbang-lanjut">
          <span>Lanjutkan ke Login Toko</span>
        </button>

        ${riwayatKlien.length > 0 ? `
          <div class="stack" style="gap: 6px; padding: 10px 12px; background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-md);">
            <div class="text-xs fw-semibold text-muted">Toko Klien Tersimpan di Perangkat Ini:</div>
            <div class="row" style="gap: 6px; flex-wrap: wrap;">
              ${riwayatKlien.map((r) => `
                <button type="button" class="btn btn-secondary btn-sm btn-login-quick-klien" data-kode="${escapeHtml(r.kode_toko)}">
                  <strong class="mono" style="color: var(--primary);">${escapeHtml(r.kode_toko)}</strong>
                  ${r.nama_toko && r.nama_toko !== r.kode_toko ? `<span>• ${escapeHtml(r.nama_toko)}</span>` : ''}
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap; padding-top: var(--sp-2); border-top: 1px dashed var(--border);">
          <button type="button" class="btn btn-outline-primary btn-sm grow" id="btn-gerbang-demo">
            <span>Coba Akun Demo</span>
          </button>
          <button type="button" class="btn btn-ghost btn-sm text-muted" id="btn-masuk-toko-utama">
            <span>Login Toko Utama</span>
          </button>
        </div>
      </form>
    `;

    modalLoginRef = showModal({
      title: 'Masuk Akun Klien',
      body: gateHtml,
      closeOnOverlay: false,
      closable: false,
      onClose: () => {
        modalLoginRef = null;
      }
    });

    const btnCloseGate = modalLoginRef.el.querySelector('.btn-close-modal');
    if (btnCloseGate) btnCloseGate.style.display = 'none';

    const jalankanAktivasiGerbang = async (kodeRaw, triggerBtn) => {
      const kode = normalisasiKodeToko(kodeRaw);
      if (!kode || kode.length < 3) {
        showToast('Masukkan Kode Toko minimal 3 karakter (contoh: TB-BERKAH01).', 'warning');
        return;
      }
      if (triggerBtn) {
        triggerBtn.disabled = true;
        triggerBtn.setAttribute('aria-busy', 'true');
      }
      try {
        const st = await aktivasiKodeToko(kode);
        const modalToClose = modalLoginRef;
        modalLoginRef = null;
        modalToClose?.close();
        if (st.diizinkan) {
          showToast(`Terhubung ke ${st.nama_toko || kode}. Silakan login dengan akun toko Anda.`, 'success', 3000);
          window.location.reload();
        } else {
          tampilkanLayarKunciLisensi(st, () => window.location.reload());
        }
      } catch (err) {
        showToast(err.message || 'Kode Toko tidak ditemukan atau gagal terhubung.', 'error', 4500);
        if (triggerBtn) {
          triggerBtn.disabled = false;
          triggerBtn.removeAttribute('aria-busy');
        }
      }
    };

    const formGate = modalLoginRef.el.querySelector('#form-gerbang-kode-klien');
    formGate?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = modalLoginRef?.el?.querySelector('#inp-gerbang-kode-toko');
      const btn = modalLoginRef?.el?.querySelector('#btn-gerbang-lanjut');
      await jalankanAktivasiGerbang(inp?.value || '', btn);
    });

    modalLoginRef.el.querySelectorAll('.btn-login-quick-klien').forEach((btnQuick) => {
      btnQuick.addEventListener('click', async () => {
        await jalankanAktivasiGerbang(btnQuick.getAttribute('data-kode') || '', btnQuick);
      });
    });

    modalLoginRef.el.querySelector('#btn-gerbang-demo')?.addEventListener('click', async (e) => {
      await jalankanAktivasiGerbang('TB-AKUNDEMO', e.currentTarget);
    });

    modalLoginRef.el.querySelector('#btn-masuk-toko-utama')?.addEventListener('click', () => {
      const modalToClose = modalLoginRef;
      modalLoginRef = null;
      modalToClose?.close();
      tampilkanModalLogin(onSuccess, { paksaFormUtama: true });
    });
    return;
  }

  const statusLis = ambilStatusLisensiAktif();
  const infoTenant = ambilInfoTenantLokal();
  const namaTokoState = store.getNamaToko ? store.getNamaToko() : 'POS Toko';
  const namaTokoLis = statusLis?.nama_toko || infoTenant?.nama_toko || '';
  const namaToko = kodeTokoAktif
    ? ((namaTokoState && namaTokoState !== 'POS Toko') ? namaTokoState : (namaTokoLis || kodeTokoAktif))
    : namaTokoState;
  const isDemoTenant = kodeTokoAktif === 'TB-AKUNDEMO' || kodeTokoAktif.startsWith('TB-DEMO');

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
    : `<div class="row-between" style="background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-md); padding: 8px 12px; gap: var(--sp-2);">
         <div class="stack" style="gap: 2px; min-width: 0;">
           <span class="text-2xs fw-bold uppercase text-muted" style="letter-spacing: 0.04em;">Mode Pengelola</span>
           <span class="text-xs fw-semibold" style="color: var(--text);">Toko Utama</span>
         </div>
         <button type="button" class="btn btn-secondary btn-xs" id="btn-kembali-gerbang-klien" style="flex-shrink: 0;">
           Masuk Akun Klien
         </button>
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
    title: kodeTokoAktif ? `Login Klien — ${kodeTokoAktif}` : 'Login Pengelola (Toko Utama)',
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

  modalLoginRef.el.querySelector('#btn-kembali-gerbang-klien')?.addEventListener('click', () => {
    const modalToClose = modalLoginRef;
    modalLoginRef = null;
    modalToClose?.close();
    tampilkanModalLogin(onSuccess, { paksaFormUtama: false });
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
  }, { paksaFormUtama: !ambilKodeTokoAktif() });
}

