/**
 * addon.js — Etalase Perlengkapan, Perangkat Kasir & ATK Add-On (#/addon)
 * Tersedia untuk seluruh member (Paket Basic & Bisnis Pro).
 * - Etalase live dari Supabase (addon.list) + harga spesial otomatis bagi member Bisnis Pro
 * - Keranjang belanja Add-On & Checkout otomatis terisi profil toko + 5 rekening resmi
 * - Pesanan tersimpan permanen di Supabase (addon.pesan) + konfirmasi otomatis ke WhatsApp
 * - Tab Riwayat Pesanan Saya (addon.riwayat) lengkap dengan status pengiriman & nomor resi
 */

import { CONFIG } from '../config.js';
import { saasCall } from '../api.js';
import { store } from '../state.js';
import { ICONS, showToast, showModal } from '../utils/ui.js';
import { renderSkeleton } from '../utils/dom.js';
import { escapeHtml, formatRupiah, formatTanggal } from '../utils/format.js';
import { REKENING_UPGRADE_PRO } from '../utils/lisensi.js';
import { bukaTautanEksternal } from '../utils/native.js';

const STATUS_META = {
  menunggu_bayar: { label: 'Menunggu Pembayaran', cls: 'badge-warning' },
  diproses: { label: 'Sedang Diproses', cls: 'badge-info' },
  dikirim: { label: 'Dalam Pengiriman', cls: 'badge-primary' },
  selesai: { label: 'Selesai', cls: 'badge-success' },
  batal: { label: 'Dibatalkan', cls: 'badge-danger' }
};

const STOK_META = {
  tersedia: { label: 'Tersedia', cls: 'badge-success' },
  preorder: { label: 'Pre-Order', cls: 'badge-info' },
  habis: { label: 'Stok Habis', cls: 'badge-danger' }
};

export function renderAddonModule(container) {
  const state = {
    tab: 'etalase', // 'etalase' | 'riwayat'
    kategori: 'Semua',
    q: '',
    loading: true,
    loadingRiwayat: false,
    isPro: Boolean(store.isPro()),
    tenantInfo: store.getTenant() || {},
    items: [],
    riwayat: [],
    cart: new Map() // addon_id -> qty
  };

  function getHargaAktif(p) {
    const hargaReg = Number(p.harga_rp) || 0;
    const hargaPro = Number(p.harga_pro_rp) || 0;
    if (state.isPro && hargaPro > 0 && hargaPro < hargaReg) {
      return { harga: hargaPro, isDiskonPro: true, hargaReg };
    }
    return { harga: hargaReg, isDiskonPro: false, hargaReg };
  }

  function hitungRingkasanKeranjang() {
    let totalQty = 0;
    let totalRp = 0;
    const list = [];
    for (const [id, qty] of state.cart.entries()) {
      const p = state.items.find((x) => x.id === id);
      if (!p || qty <= 0) continue;
      const { harga, isDiskonPro } = getHargaAktif(p);
      const sub = harga * qty;
      totalQty += qty;
      totalRp += sub;
      list.push({ produk: p, qty, harga, isDiskonPro, subtotal: sub });
    }
    return { totalQty, totalRp, list };
  }

  async function muatKatalog() {
    state.loading = true;
    render();
    try {
      const token = store.get('token');
      const res = await saasCall('addon.list', {}, { token, timeoutMs: 20000 });
      state.items = Array.isArray(res.items) ? res.items : [];
      state.isPro = Boolean(res.is_pro ?? store.isPro());
      if (res.tenant) state.tenantInfo = { ...state.tenantInfo, ...res.tenant };
    } catch (err) {
      showToast(err?.message || 'Gagal memuat katalog perlengkapan kasir.', 'error', 4000);
    } finally {
      state.loading = false;
      render();
    }
  }

  async function muatRiwayat() {
    state.loadingRiwayat = true;
    render();
    try {
      const token = store.get('token');
      const res = await saasCall('addon.riwayat', {}, { token, timeoutMs: 20000 });
      state.riwayat = Array.isArray(res.items) ? res.items : [];
    } catch (err) {
      showToast(err?.message || 'Gagal memuat riwayat pesanan perlengkapan.', 'error', 4000);
    } finally {
      state.loadingRiwayat = false;
      render();
    }
  }

  function buildPesanWaOrder(order, bankNama = '') {
    const waAdmin = String(CONFIG.SUPPORT_WA || '6285733242474').replace(/\D/g, '');
    const itemsArr = Array.isArray(order.items) ? order.items : [];
    const rincian = itemsArr.map((it, idx) =>
      `${idx + 1}. ${it.nama} (${it.qty} ${it.satuan || 'Unit'}) = ${formatRupiah(it.subtotal_rp)}`
    ).join('\n');

    const baris = [
      `Halo Admin GAFFI DIGITAL POS, saya ingin konfirmasi pesanan *Add-On Perlengkapan Kasir*:`,
      ``,
      `No. Pesanan: *${order.no_pesanan}*`,
      order.kode_toko ? `Kode Toko: *${order.kode_toko}* (${order.nama_toko || '-'})` : `Nama Toko: *${order.nama_toko || '-'}*`,
      `Pemesan: ${order.nama_pemesan}`,
      `No. WA: ${order.no_wa}`,
      `Alamat Kirim: ${order.alamat_kirim}`,
      ``,
      `*Rincian Pesanan:*`,
      rincian,
      ``,
      `*Total Pembayaran: ${formatRupiah(order.total_rp)}*`,
      bankNama ? `Rekening Tujuan: ${bankNama} a.n. NOVAN RESTU UTOMO` : `Metode Bayar: ${order.metode_bayar || 'Transfer Bank'}`,
      order.catatan_pemesan ? `Catatan: ${order.catatan_pemesan}` : '',
      ``,
      `Mohon info ongkir & konfirmasi pesanan saya ya. Terima kasih.`
    ].filter((x, i, arr) => x !== '' || (i > 0 && arr[i - 1] !== ''));

    return `https://wa.me/${waAdmin}?text=${encodeURIComponent(baris.join('\n'))}`;
  }

  function bukaModalCheckout() {
    const ring = hitungRingkasanKeranjang();
    if (!ring.list.length) {
      showToast('Keranjang perlengkapan masih kosong.', 'warning');
      return;
    }

    const toko = store.get('toko') || {};
    const user = store.get('user') || {};
    const tInfo = state.tenantInfo || {};
    const defaultNama = user.nama || tInfo.pemilik_nama || '';
    const defaultWa = tInfo.pemilik_hp || toko.hp || '';
    const defaultAlamat = tInfo.alamat || toko.alamat || '';
    let bankAktif = REKENING_UPGRADE_PRO[0];

    const modal = showModal({
      title: `Konfirmasi Pesanan Perlengkapan Kasir (${ring.totalQty} Item)`,
      size: 'md',
      body: `
        <form id="form-checkout-addon" class="stack" style="gap: var(--sp-3);">
          <div class="card card-body stack" style="gap: 8px; padding: var(--sp-3); background: var(--surface-2);">
            <div class="row-between items-center">
              <div class="fw-bold text-sm">Rincian Keranjang Anda</div>
              ${state.isPro ? '<span class="badge badge-success text-2xs">Harga Spesial Bisnis Pro Aktif</span>' : ''}
            </div>
            <div class="stack" style="gap: 6px;">
              ${ring.list.map((it) => `
                <div class="row-between items-center" style="gap: 8px; padding-bottom: 6px; border-bottom: 1px dashed var(--border);">
                  <div style="min-width: 0; flex: 1;">
                    <div class="fw-semibold text-xs">${escapeHtml(it.produk.nama)}</div>
                    <div class="text-2xs text-muted">${it.qty} ${escapeHtml(it.produk.satuan || 'Unit')} &times; ${formatRupiah(it.harga)}</div>
                  </div>
                  <div class="mono fw-bold text-xs" style="flex-shrink: 0;">${formatRupiah(it.subtotal)}</div>
                </div>
              `).join('')}
            </div>
            <div class="row-between items-center" style="padding-top: 4px;">
              <span class="fw-bold text-sm">Estimasi Subtotal (Belum Ongkir)</span>
              <span class="mono fw-bold text-lg text-primary">${formatRupiah(ring.totalRp)}</span>
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="co-addon-nama">Nama Penerima <span class="wajib">*</span></label>
              <input type="text" class="input" id="co-addon-nama" name="nama_pemesan" value="${escapeHtml(defaultNama)}" required>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="co-addon-wa">No. WhatsApp Aktif <span class="wajib">*</span></label>
              <input type="tel" class="input mono" id="co-addon-wa" name="no_wa" value="${escapeHtml(defaultWa)}" placeholder="08xxxxxxxxxx" required>
            </div>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="co-addon-alamat">Alamat Pengiriman Lengkap <span class="wajib">*</span></label>
            <textarea class="input" id="co-addon-alamat" name="alamat_kirim" rows="2" placeholder="Jalan, RT/RW, Desa/Kelurahan, Kecamatan, Kabupaten/Kota, Kode Pos" required>${escapeHtml(defaultAlamat)}</textarea>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="co-addon-catatan">Catatan Tambahan (Opsional)</label>
            <input type="text" class="input" id="co-addon-catatan" name="catatan_pemesan" placeholder="Contoh: minta bantu setting printer Bluetooth / ekspedisi J&amp;T">
          </div>

          <div class="card card-body stack" style="gap: 8px; padding: var(--sp-3); border: 1px solid var(--border);">
            <div class="row-between items-center" style="flex-wrap: wrap; gap: 4px;">
              <div class="fw-bold text-xs">Pilih Rekening Tujuan Transfer</div>
              <span class="badge badge-info text-2xs">a.n. NOVAN RESTU UTOMO</span>
            </div>
            <div class="stack" style="gap: 6px;" id="addon-bank-list">
              ${REKENING_UPGRADE_PRO.map((b, idx) => `
                <div class="row-between items-center addon-bank-item" data-bank-id="${escapeHtml(b.id)}" style="gap: 8px; padding: 7px 9px; border-radius: var(--radius-md); border: 1.5px solid ${idx === 0 ? 'var(--primary)' : 'var(--border)'}; background: ${idx === 0 ? 'var(--primary-soft)' : 'var(--surface-2)'}; cursor: pointer;">
                  <div class="row items-center" style="gap: 8px; min-width: 0;">
                    <div style="flex-shrink: 0; display: flex; align-items: center;">${b.logoSvg}</div>
                    <div style="min-width: 0;">
                      <div class="fw-bold mono text-xs">${escapeHtml(b.nomor)}</div>
                      <div class="text-2xs text-muted">${escapeHtml(b.nama)}</div>
                    </div>
                  </div>
                  <button type="button" class="btn btn-secondary btn-xs btn-copy-addon-rek" data-rek="${escapeHtml(b.nomor)}" data-bank="${escapeHtml(b.nama)}">
                    ${ICONS.copy}
                    <span>Salin</span>
                  </button>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="row" style="gap: var(--sp-2);">
            <button type="submit" class="btn btn-primary grow" id="btn-submit-addon-order">
              ${ICONS.messageCircle}
              <span>Buat Pesanan &amp; Konfirmasi WA</span>
            </button>
            <button type="button" class="btn btn-secondary" id="btn-batal-addon-order">Batal</button>
          </div>
        </form>
      `
    });

    modal.el.querySelectorAll('.addon-bank-item').forEach((row) => {
      row.addEventListener('click', () => {
        const id = row.getAttribute('data-bank-id');
        const found = REKENING_UPGRADE_PRO.find((x) => x.id === id);
        if (!found) return;
        bankAktif = found;
        modal.el.querySelectorAll('.addon-bank-item').forEach((r) => {
          const sel = r.getAttribute('data-bank-id') === id;
          r.style.borderColor = sel ? 'var(--primary)' : 'var(--border)';
          r.style.background = sel ? 'var(--primary-soft)' : 'var(--surface-2)';
        });
      });
    });

    modal.el.querySelectorAll('.btn-copy-addon-rek').forEach((btn) => {
      btn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const rek = btn.getAttribute('data-rek') || '';
        const bank = btn.getAttribute('data-bank') || '';
        try {
          await navigator.clipboard.writeText(rek);
          showToast(`No. rekening ${bank} (${rek}) disalin!`, 'success', 2200);
        } catch (_) {
          showToast(`Nomor ${bank}: ${rek}`, 'info', 3000);
        }
      });
    });

    modal.el.querySelector('#btn-batal-addon-order')?.addEventListener('click', () => modal.close());

    modal.el.querySelector('#form-checkout-addon')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.currentTarget);
      const btn = modal.el.querySelector('#btn-submit-addon-order');
      btn.disabled = true;
      try {
        const token = store.get('token');
        const payload = {
          nama_pemesan: String(fd.get('nama_pemesan') || '').trim(),
          no_wa: String(fd.get('no_wa') || '').trim(),
          alamat_kirim: String(fd.get('alamat_kirim') || '').trim(),
          catatan_pemesan: String(fd.get('catatan_pemesan') || '').trim(),
          metode_bayar: bankAktif ? `${bankAktif.nama} (${bankAktif.nomor})` : 'Transfer Bank',
          items: ring.list.map((it) => ({ addon_id: it.produk.id, qty: it.qty }))
        };
        const res = await saasCall('addon.pesan', payload, { token, timeoutMs: 25000 });
        state.cart.clear();
        modal.close();
        showToast(res.pesan || 'Pesanan berhasil dibuat!', 'success', 4000);
        if (res.order) {
          bukaTautanEksternal(buildPesanWaOrder(res.order, bankAktif ? `${bankAktif.nama} ${bankAktif.nomor}` : ''));
        }
        state.tab = 'riwayat';
        muatRiwayat();
      } catch (err) {
        showToast(err?.message || 'Gagal mengirim pesanan perlengkapan.', 'error', 4500);
        btn.disabled = false;
      }
    });
  }

  function render() {
    const ring = hitungRingkasanKeranjang();
    const kategoriSet = ['Semua', ...new Set(state.items.map((p) => p.kategori).filter(Boolean))];
    const qLower = state.q.trim().toLowerCase();
    const filtered = state.items.filter((p) => {
      if (state.kategori !== 'Semua' && p.kategori !== state.kategori) return false;
      if (!qLower) return true;
      return (
        String(p.nama || '').toLowerCase().includes(qLower) ||
        String(p.kategori || '').toLowerCase().includes(qLower) ||
        String(p.deskripsi || '').toLowerCase().includes(qLower) ||
        String(p.spesifikasi || '').toLowerCase().includes(qLower)
      );
    });

    container.innerHTML = `
      <div class="stack" style="gap: var(--sp-4); padding-bottom: ${ring.totalQty > 0 ? '96px' : 'var(--sp-4)'};">
        <div class="page-header">
          <div class="page-header-info">
            <h1 class="page-title">Perlengkapan &amp; Add-On Kasir</h1>
            <p class="page-subtitle">Lengkapi operasional toko Anda dengan kertas struk thermal, printer Bluetooth, scanner barcode, laci uang &amp; tablet siap pakai.</p>
          </div>
          <div class="row page-header-actions" style="gap: var(--sp-2); flex-wrap: wrap;">
            ${state.isPro ? '<span class="badge badge-success">Diskon Member Bisnis Pro Aktif</span>' : '<span class="badge badge-info">Tersedia untuk Semua Paket</span>'}
            <button type="button" class="btn btn-secondary btn-sm" id="btn-addon-refresh">
              ${ICONS.refresh}
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        <div class="segmented" id="tabs-addon" role="tablist">
          <button type="button" class="${state.tab === 'etalase' ? 'active' : ''}" aria-pressed="${state.tab === 'etalase'}" data-addon-tab="etalase">
            ${ICONS.shoppingBag}
            <span>Etalase Perlengkapan (${state.items.length})</span>
          </button>
          <button type="button" class="${state.tab === 'riwayat' ? 'active' : ''}" aria-pressed="${state.tab === 'riwayat'}" data-addon-tab="riwayat">
            ${ICONS.clipboard}
            <span>Pesanan Saya (${state.riwayat.length})</span>
          </button>
        </div>

        ${state.tab === 'etalase' ? `
          <div class="card card-body stack" style="gap: var(--sp-3);">
            <div class="row-between" style="gap: var(--sp-2); flex-wrap: wrap;">
              <div class="row" style="gap: 6px; flex-wrap: wrap;">
                ${kategoriSet.map((k) => `
                  <button type="button" class="btn btn-xs ${state.kategori === k ? 'btn-primary' : 'btn-secondary'}" data-addon-kat="${escapeHtml(k)}">
                    ${escapeHtml(k)}
                  </button>
                `).join('')}
              </div>
              <div class="input-group" style="max-width: 300px; flex: 1 1 220px;">
                <span class="input-icon">${ICONS.search}</span>
                <input type="search" class="input" id="inp-addon-cari" placeholder="Cari printer, kertas, scanner..." value="${escapeHtml(state.q)}">
              </div>
            </div>

            ${state.loading ? renderSkeleton('cards', 4) : (
              !filtered.length ? `
                <div class="empty-state" style="padding: var(--sp-8) var(--sp-4);">
                  <div class="empty-state-icon">${ICONS.shoppingBag}</div>
                  <div class="empty-state-title">Belum Ada Produk Perlengkapan</div>
                  <div class="empty-state-desc">Tidak ditemukan perlengkapan pada filter ini. Coba pilih kategori "Semua".</div>
                </div>
              ` : `
                <div class="addon-grid">
                  ${filtered.map((p) => {
                    const { harga, isDiskonPro, hargaReg } = getHargaAktif(p);
                    const hargaCoret = Number(p.harga_coret_rp) || 0;
                    const hargaPro = Number(p.harga_pro_rp) || 0;
                    const stokInfo = STOK_META[p.status_stok] || STOK_META.tersedia;
                    const isHabis = p.status_stok === 'habis';
                    const qtyInCart = state.cart.get(p.id) || 0;
                    return `
                      <article class="card addon-card ${qtyInCart > 0 ? 'is-in-cart' : ''}">
                        <div class="addon-card-media">
                          ${p.foto_url
                            ? `<img src="${escapeHtml(p.foto_url)}" alt="${escapeHtml(p.nama)}" loading="lazy" decoding="async">`
                            : `<div class="addon-card-placeholder">${ICONS.shoppingBag}<span>${escapeHtml(p.kategori || 'Perlengkapan')}</span></div>`
                          }
                          <div class="addon-card-badges">
                            ${p.badge ? `<span class="badge badge-primary badge-xs">${escapeHtml(p.badge)}</span>` : '<span></span>'}
                            <span class="badge ${stokInfo.cls} badge-xs">${escapeHtml(stokInfo.label)}</span>
                          </div>
                        </div>

                        <div class="addon-card-body">
                          <div class="text-2xs text-muted uppercase fw-semibold">${escapeHtml(p.kategori || 'Perlengkapan')}</div>
                          <h3 class="addon-card-title">${escapeHtml(p.nama)}</h3>
                          ${p.deskripsi ? `<p class="text-xs text-muted addon-card-desc">${escapeHtml(p.deskripsi)}</p>` : ''}
                          ${p.spesifikasi ? `<div class="text-2xs addon-card-spec">${escapeHtml(p.spesifikasi)}</div>` : ''}

                          <div class="addon-card-price-box">
                            <div class="row items-center" style="gap: 6px; flex-wrap: wrap;">
                              <span class="mono fw-bold text-lg text-primary">${formatRupiah(harga)}</span>
                              <span class="text-2xs text-muted">/ ${escapeHtml(p.satuan || 'Unit')}</span>
                              ${(hargaCoret > harga || isDiskonPro)
                                ? `<span class="mono text-2xs text-muted" style="text-decoration: line-through;">${formatRupiah(isDiskonPro ? hargaReg : hargaCoret)}</span>`
                                : ''
                              }
                            </div>
                            ${isDiskonPro
                              ? `<div class="text-2xs text-success fw-semibold">Hemat ${formatRupiah(hargaReg - harga)} (Harga Khusus Bisnis Pro)</div>`
                              : (!state.isPro && hargaPro > 0 && hargaPro < hargaReg
                                ? `<div class="text-2xs text-info fw-medium">Member Bisnis Pro: ${formatRupiah(hargaPro)}</div>`
                                : '')
                            }
                          </div>
                        </div>

                        <div class="addon-card-foot">
                          ${isHabis ? `
                            <button type="button" class="btn btn-secondary btn-sm btn-block" disabled>Stok Habis</button>
                          ` : (qtyInCart > 0 ? `
                            <div class="row-between items-center" style="gap: 6px;">
                              <button type="button" class="btn btn-secondary btn-sm" data-cart-dec="${escapeHtml(p.id)}" aria-label="Kurangi jumlah">${ICONS.minus}</button>
                              <span class="mono fw-bold text-sm grow text-center">${qtyInCart} ${escapeHtml(p.satuan || 'Unit')}</span>
                              <button type="button" class="btn btn-primary btn-sm" data-cart-inc="${escapeHtml(p.id)}" aria-label="Tambah jumlah">${ICONS.plus}</button>
                            </div>
                          ` : `
                            <button type="button" class="btn btn-primary btn-sm btn-block" data-cart-add="${escapeHtml(p.id)}">
                              ${ICONS.plus}
                              <span>Tambah ke Pesanan</span>
                            </button>
                          `)}
                        </div>
                      </article>
                    `;
                  }).join('')}
                </div>
              `
            )}
          </div>
        ` : `
          <div class="card card-body stack" style="gap: var(--sp-3);">
            <div class="row-between items-center">
              <div class="fw-bold text-sm">Riwayat Pesanan Perlengkapan Toko Anda</div>
              <button type="button" class="btn btn-secondary btn-xs" id="btn-riwayat-refresh">${ICONS.refresh}<span>Segarkan</span></button>
            </div>
            ${state.loadingRiwayat ? renderSkeleton('table', 3) : (
              !state.riwayat.length ? `
                <div class="empty-state" style="padding: var(--sp-8) var(--sp-4);">
                  <div class="empty-state-icon">${ICONS.clipboard}</div>
                  <div class="empty-state-title">Belum Ada Pesanan Add-On</div>
                  <div class="empty-state-desc">Pesan kertas struk, printer thermal, atau paket kasir dari tab Etalase Perlengkapan.</div>
                </div>
              ` : `
                <div class="stack" style="gap: var(--sp-3);">
                  ${state.riwayat.map((o) => {
                    const sm = STATUS_META[o.status] || STATUS_META.menunggu_bayar;
                    const itemsArr = Array.isArray(o.items) ? o.items : [];
                    return `
                      <div class="card card-body stack" style="gap: 8px; padding: var(--sp-3); border: 1px solid var(--border);">
                        <div class="row-between items-center" style="gap: 8px; flex-wrap: wrap;">
                          <div class="row items-center" style="gap: 8px; flex-wrap: wrap;">
                            <span class="mono fw-bold text-sm">${escapeHtml(o.no_pesanan)}</span>
                            <span class="badge ${sm.cls} badge-xs">${escapeHtml(sm.label)}</span>
                          </div>
                          <span class="text-2xs text-muted">${formatTanggal(o.created_at, true)}</span>
                        </div>

                        <div class="stack" style="gap: 4px; padding: 8px 10px; background: var(--surface-2); border-radius: var(--radius-md);">
                          ${itemsArr.map((it) => `
                            <div class="row-between text-xs">
                              <span>${escapeHtml(it.nama)} &times; <strong>${it.qty} ${escapeHtml(it.satuan || 'Unit')}</strong></span>
                              <span class="mono fw-semibold">${formatRupiah(it.subtotal_rp)}</span>
                            </div>
                          `).join('')}
                        </div>

                        ${o.no_resi ? `
                          <div class="row-between items-center" style="gap: 8px; padding: 8px 10px; background: var(--primary-soft); border: 1px solid var(--primary); border-radius: var(--radius-md); flex-wrap: wrap;">
                            <div class="text-xs">
                              <strong>Pengiriman (${escapeHtml(o.ekspedisi || 'Ekspedisi')}):</strong>
                              <span class="mono fw-bold" style="margin-left: 4px;">${escapeHtml(o.no_resi)}</span>
                            </div>
                            <button type="button" class="btn btn-secondary btn-xs" data-copy-resi="${escapeHtml(o.no_resi)}">${ICONS.copy}<span>Salin Resi</span></button>
                          </div>
                        ` : ''}

                        ${o.catatan_admin ? `<div class="text-xs text-muted"><strong>Catatan Admin:</strong> ${escapeHtml(o.catatan_admin)}</div>` : ''}

                        <div class="row-between items-center" style="gap: 8px; flex-wrap: wrap; padding-top: 4px; border-top: 1px solid var(--border);">
                          <div>
                            <div class="text-2xs text-muted">Total Pesanan</div>
                            <div class="mono fw-bold text-md text-primary">${formatRupiah(o.total_rp)}</div>
                          </div>
                          <button type="button" class="btn btn-secondary btn-xs" data-wa-order="${escapeHtml(o.id)}">
                            ${ICONS.messageCircle}
                            <span>Konfirmasi via WA</span>
                          </button>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              `
            )}
          </div>
        `}

        ${ring.totalQty > 0 && state.tab === 'etalase' ? `
          <div class="addon-floating-cart" id="addon-floating-cart">
            <div>
              <div class="text-2xs" style="opacity: 0.9;">Keranjang Perlengkapan (${ring.totalQty} item)</div>
              <div class="mono fw-bold text-md">${formatRupiah(ring.totalRp)}</div>
            </div>
            <div class="row" style="gap: 6px;">
              <button type="button" class="btn btn-secondary btn-xs" id="btn-addon-clear-cart">Kosongkan</button>
              <button type="button" class="btn btn-secondary btn-sm fw-bold" id="btn-addon-checkout" style="color: var(--primary); background: var(--surface);">
                <span>Lanjut Pemesanan</span>
                ${ICONS.arrowRight}
              </button>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    // Bind events
    container.querySelector('#btn-addon-refresh')?.addEventListener('click', () => {
      if (state.tab === 'etalase') muatKatalog();
      else muatRiwayat();
    });
    container.querySelector('#btn-riwayat-refresh')?.addEventListener('click', () => muatRiwayat());

    container.querySelectorAll('[data-addon-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.getAttribute('data-addon-tab');
        if (state.tab === t) return;
        state.tab = t;
        if (t === 'riwayat') muatRiwayat();
        else render();
      });
    });

    container.querySelectorAll('[data-addon-kat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.kategori = btn.getAttribute('data-addon-kat') || 'Semua';
        render();
      });
    });

    container.querySelector('#inp-addon-cari')?.addEventListener('input', (e) => {
      state.q = e.target.value;
      render();
      const inp = container.querySelector('#inp-addon-cari');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    });

    container.querySelectorAll('[data-cart-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-cart-add');
        state.cart.set(id, (state.cart.get(id) || 0) + 1);
        render();
      });
    });

    container.querySelectorAll('[data-cart-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-cart-inc');
        state.cart.set(id, Math.min(999, (state.cart.get(id) || 0) + 1));
        render();
      });
    });

    container.querySelectorAll('[data-cart-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-cart-dec');
        const next = (state.cart.get(id) || 0) - 1;
        if (next <= 0) state.cart.delete(id);
        else state.cart.set(id, next);
        render();
      });
    });

    container.querySelector('#btn-addon-clear-cart')?.addEventListener('click', () => {
      state.cart.clear();
      render();
    });

    container.querySelector('#btn-addon-checkout')?.addEventListener('click', () => bukaModalCheckout());

    container.querySelectorAll('[data-copy-resi]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const resi = btn.getAttribute('data-copy-resi') || '';
        try {
          await navigator.clipboard.writeText(resi);
          showToast(`No. Resi ${resi} disalin!`, 'success', 2200);
        } catch (_) {
          showToast(`Resi: ${resi}`, 'info', 3000);
        }
      });
    });

    container.querySelectorAll('[data-wa-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-wa-order');
        const order = state.riwayat.find((x) => x.id === id);
        if (order) bukaTautanEksternal(buildPesanWaOrder(order));
      });
    });
  }

  muatKatalog();
}
