/**
 * restock-assistant.js — Asisten Restock & Daftar Pesanan (PO) ke WhatsApp Supplier
 * Mengumpulkan otomatis seluruh produk/varian dengan stok <= stok_min (habis & menipis),
 * menghitung saran jumlah order & estimasi modal kulakan (HPP), lalu 1-klik kirim PO ke WA Supplier.
 */

import { apiCall, ambilSemuaProdukLokalAktif } from '../api.js';
import { store } from '../state.js';
import { ICONS, showModal, showToast } from './ui.js';
import { escapeHtml, formatRupiah, formatQty, formatTanggal } from './format.js';
import { bukaTautanEksternal } from './native.js';

function normalisasiHpWa(hp) {
  const digits = String(hp || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('8')) return '62' + digits;
  return digits;
}

function ekstrakItemKritis(daftarProduk = []) {
  const hasil = [];
  (daftarProduk || []).forEach((p) => {
    if (!p || p.aktif === false) return;
    const punyaVar = p.punya_varian && Array.isArray(p.varian) && p.varian.length > 0;
    if (punyaVar) {
      p.varian.forEach((v) => {
        if (v.aktif === false) return;
        const stok = Number(v.stok || 0);
        const min = Number(v.stok_min || 0);
        if (stok <= min) {
          const target = min > 0 ? Math.max(min * 2, min + 5) : 10;
          hasil.push({
            key: `${p.id}__${v.id}`,
            produk_id: p.id,
            varian_id: v.id,
            nama: `${p.nama} (${v.nama_varian})`,
            sku: v.sku || p.sku || '-',
            satuan: p.satuan_dasar || 'PCS',
            stok,
            stok_min: min,
            hpp: Number(v.hpp || p.hpp || 0),
            qty_order: Math.max(1, Math.ceil(target - Math.max(0, stok))),
            selected: true,
            status: stok <= 0 ? 'habis' : 'menipis'
          });
        }
      });
    } else {
      const stok = Number(p.stok || 0);
      const min = Number(p.stok_min || 0);
      if (stok <= min) {
        const target = min > 0 ? Math.max(min * 2, min + 5) : 10;
        hasil.push({
          key: `${p.id}__`,
          produk_id: p.id,
          varian_id: '',
          nama: p.nama || '',
          sku: p.sku || '-',
          satuan: p.satuan_dasar || 'PCS',
          stok,
          stok_min: min,
          hpp: Number(p.hpp || 0),
          qty_order: Math.max(1, Math.ceil(target - Math.max(0, stok))),
          selected: true,
          status: stok <= 0 ? 'habis' : 'menipis'
        });
      }
    }
  });

  // Prioritaskan Stok Habis paling atas, lalu rasio stok terkecil
  hasil.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'habis' ? -1 : 1;
    if (a.stok !== b.stok) return a.stok - b.stok;
    return String(a.nama).localeCompare(String(b.nama));
  });
  return hasil;
}

function susunTeksPoSupplier({ tokoNama, tokoAlamat, supplier, itemsDipilih, catatan }) {
  const tgl = formatTanggal(new Date());
  const garis = '------------------------------';
  const sapaan = supplier
    ? `Halo *${supplier.nama}*${supplier.kontak ? ` (${supplier.kontak})` : ''},`
    : 'Halo Bapak/Ibu Supplier,';

  const baris = [
    sapaan,
    `Berikut daftar pesanan restock (PO) dari *${tokoNama}* (${tgl}):`,
    garis
  ];

  itemsDipilih.forEach((it, idx) => {
    baris.push(`${idx + 1}. *${it.nama}* — *${formatQty(it.qty_order)} ${it.satuan}*`);
  });

  baris.push(garis);
  baris.push(`Total Jenis Barang: *${itemsDipilih.length} item*`);
  if (tokoAlamat) baris.push(`Alamat Pengiriman : ${tokoAlamat}`);
  if (catatan) baris.push(`Catatan           : ${catatan}`);
  baris.push('', 'Mohon konfirmasi ketersediaan, harga terbaru, dan jadwal pengirimannya. Terima kasih.');
  return baris.join('\n');
}

/**
 * Buka Modal Asisten Restock & Daftar Belanja PO ke Supplier
 */
export async function bukaModalAsistenRestock() {
  const cfg = store.get('pengaturan') || {};
  const tokoStore = store.get('toko') || {};
  const tokoNama = cfg.toko_nama || tokoStore.nama || 'Toko Bangunan';
  const tokoAlamat = cfg.toko_alamat || tokoStore.alamat || '';

  const modal = showModal({
    title: 'Asisten Restock & Daftar Belanja Supplier',
    size: 'lg',
    body: `
      <div id="restock-root" class="stack" style="gap: var(--sp-3);">
        <div class="row" style="justify-content: center; align-items: center; gap: 8px; padding: var(--sp-6); color: var(--text-muted);">
          <div class="spinner spinner-sm"></div>
          <span class="text-sm">Memindai barang stok habis &amp; menipis...</span>
        </div>
      </div>
    `,
    footer: `
      <div class="rst-footer-actions">
        <button type="button" class="btn btn-secondary btn-sm rst-btn-beli" id="btn-rst-buka-pembelian">
          ${ICONS.shoppingBag}
          <span>Buka Pembelian</span>
        </button>
        <button type="button" class="btn btn-secondary btn-sm rst-btn-salin" id="btn-rst-salin" disabled>
          ${ICONS.copy}
          <span>Salin PO</span>
        </button>
        <button type="button" class="btn btn-primary btn-sm rst-btn-wa" id="btn-rst-kirim-wa" disabled>
          ${ICONS.messageCircle}
          <span>Kirim PO ke WA Supplier</span>
        </button>
      </div>
    `
  });

  const root = modal.el.querySelector('#restock-root');
  const btnSalin = modal.el.querySelector('#btn-rst-salin');
  const btnKirimWa = modal.el.querySelector('#btn-rst-kirim-wa');
  const btnBukaBeli = modal.el.querySelector('#btn-rst-buka-pembelian');

  btnBukaBeli?.addEventListener('click', () => {
    modal.close();
    if (typeof window.__posNavigate === 'function') window.__posNavigate('#/pembelian');
    else window.location.hash = '#/pembelian';
  });

  let semuaItem = [];
  let daftarSupplier = [];
  let filterMode = 'semua'; // semua | habis
  let queryCari = '';
  let supplierIdAktif = '';
  let catatanPo = '';

  try {
    const localProds = ambilSemuaProdukLokalAktif();
    const [resPrd, resSup] = await Promise.all([
      localProds
        ? Promise.resolve({ items: localProds, has_more: false })
        : apiCall('produk.list', { aktif_saja: true, limit: 500, page: 1 }),
      apiCall('supplier.list', { aktif_saja: true, limit: 200 }).catch(() => ({ items: [] }))
    ]);
    let daftarProduk = Array.isArray(resPrd.items) ? [...resPrd.items] : [];
    let page = 1;
    let hasMore = Boolean(resPrd.has_more);
    while (hasMore && page < 10) {
      page += 1;
      const resNext = await apiCall('produk.list', { aktif_saja: true, limit: 500, page });
      if (Array.isArray(resNext.items) && resNext.items.length > 0) {
        daftarProduk.push(...resNext.items);
      }
      hasMore = Boolean(resNext.has_more);
    }
    semuaItem = ekstrakItemKritis(daftarProduk);
    daftarSupplier = resSup.items || [];
  } catch (err) {
    if (root) {
      root.innerHTML = `
        <div class="alert alert-danger">
          ${ICONS.alertTriangle}
          <div>Gagal memuat data restock: ${escapeHtml(err?.message || 'Koneksi terganggu')}</div>
        </div>
      `;
    }
    return;
  }

  if (semuaItem.length === 0) {
    if (root) {
      root.innerHTML = `
        <div class="card card-body text-center" style="padding: var(--sp-6); background: var(--surface-2);">
          <div style="color: var(--success); margin-bottom: var(--sp-2);">${ICONS.checkCircle}</div>
          <div class="fw-bold text-md">Semua Stok Barang Dalam Batas Aman!</div>
          <div class="text-xs text-muted" style="margin-top: 4px;">Tidak ada produk atau varian yang stoknya habis atau di bawah stok minimum saat ini.</div>
        </div>
      `;
    }
    return;
  }

  const getFilteredItems = () => {
    const q = queryCari.trim().toLowerCase();
    return semuaItem.filter((it) => {
      if (filterMode === 'habis' && it.status !== 'habis') return false;
      if (q && !String(it.nama || '').toLowerCase().includes(q) && !String(it.sku || '').toLowerCase().includes(q)) return false;
      return true;
    });
  };

  const getSelectedItems = () => semuaItem.filter((it) => it.selected && Number(it.qty_order) > 0);

  const syncSummary = () => {
    const dipilih = getSelectedItems();
    const totalModal = dipilih.reduce((s, it) => s + Math.round((Number(it.qty_order) || 0) * (Number(it.hpp) || 0)), 0);
    const totalQty = dipilih.reduce((s, it) => s + (Number(it.qty_order) || 0), 0);

    const elJml = root?.querySelector('#rst-sum-item');
    const elQty = root?.querySelector('#rst-sum-qty');
    const elModal = root?.querySelector('#rst-sum-modal');
    if (elJml) elJml.textContent = `${dipilih.length} item`;
    if (elQty) elQty.textContent = formatQty(totalQty);
    if (elModal) elModal.textContent = formatRupiah(totalModal);

    if (btnSalin) btnSalin.disabled = dipilih.length === 0;
    if (btnKirimWa) btnKirimWa.disabled = dipilih.length === 0;
  };

  const renderDaftar = () => {
    const listWrap = root?.querySelector('#rst-item-list');
    if (!listWrap) return;
    const list = getFilteredItems();

    if (list.length === 0) {
      listWrap.innerHTML = `<div class="text-xs text-muted text-center" style="padding: var(--sp-4);">Tidak ada barang cocok dengan filter ini.</div>`;
      syncSummary();
      return;
    }

    listWrap.innerHTML = list.map((it) => {
      const est = Math.round((Number(it.qty_order) || 0) * (Number(it.hpp) || 0));
      return `
        <div class="rst-item-row">
          <label class="rst-item-main">
            <input type="checkbox" class="rst-chk" data-key="${escapeHtml(it.key)}" ${it.selected ? 'checked' : ''}>
            <div class="rst-item-info">
              <div class="fw-semibold text-sm rst-item-name">${escapeHtml(it.nama)}</div>
              <div class="text-xs text-muted mono rst-item-meta">
                Sisa: <strong style="color: ${it.status === 'habis' ? 'var(--danger)' : 'var(--warning-text)'};">${formatQty(it.stok)}</strong> / Min ${formatQty(it.stok_min)} ${escapeHtml(it.satuan)}
                ${it.hpp > 0 ? ` • <span class="rst-row-est">Est: ${formatRupiah(est)}</span>` : ''}
              </div>
            </div>
          </label>
          <div class="rst-item-controls">
            <span class="badge badge-sm ${it.status === 'habis' ? 'badge-danger' : 'badge-warning'}">${it.status === 'habis' ? 'HABIS' : 'MENIPIS'}</span>
            <div class="rst-qty-wrap">
              <input type="number" class="input input-sm mono rst-qty" data-key="${escapeHtml(it.key)}" value="${it.qty_order}" min="1" step="any" aria-label="Jumlah order ${escapeHtml(it.nama)}">
              <span class="text-xs text-muted rst-item-unit">${escapeHtml(it.satuan)}</span>
            </div>
          </div>
        </div>
      `;
    }).join('');

    listWrap.querySelectorAll('.rst-chk').forEach((chk) => {
      chk.addEventListener('change', () => {
        const key = chk.getAttribute('data-key');
        const target = semuaItem.find((x) => x.key === key);
        if (target) target.selected = chk.checked;
        syncSummary();
      });
    });

    listWrap.querySelectorAll('.rst-qty').forEach((inp) => {
      inp.addEventListener('input', () => {
        const key = inp.getAttribute('data-key');
        const target = semuaItem.find((x) => x.key === key);
        const val = parseFloat(inp.value);
        if (target && isFinite(val) && val > 0) {
          target.qty_order = Math.round(val * 1000) / 1000;
          target.selected = true;
          const rowEl = inp.closest('.rst-item-row');
          const rowChk = rowEl?.querySelector('.rst-chk');
          if (rowChk) rowChk.checked = true;
          const rowEst = rowEl?.querySelector('.rst-row-est');
          if (rowEst && target.hpp > 0) {
            rowEst.textContent = `Est: ${formatRupiah(Math.round(target.qty_order * target.hpp))}`;
          }
          syncSummary();
        }
      });
    });

    syncSummary();
  };

  const jumlahHabis = semuaItem.filter((x) => x.status === 'habis').length;

  root.innerHTML = `
    <div class="form-grid cols-2" style="gap: var(--sp-2);">
      <div class="field" style="margin-bottom: 0;">
        <label class="field-label" for="rst-supplier">Tujuan Supplier (Opsional — untuk Kirim WA Langsung)</label>
        <select class="select select-sm" id="rst-supplier">
          <option value="">-- Pilih Supplier (atau kirim manual di WA) --</option>
          ${daftarSupplier.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.nama)}${s.hp ? ` (${escapeHtml(s.hp)})` : ''}</option>`).join('')}
        </select>
      </div>
      <div class="field" style="margin-bottom: 0;">
        <label class="field-label" for="rst-catatan">Catatan Pesanan (Opsional)</label>
        <input type="text" class="input input-sm" id="rst-catatan" placeholder="Cth: Mohon kirim besok pagi / tempo 14 hari">
      </div>
    </div>

    <div class="rst-summary-box">
      <div class="rst-summary-stats">
        <div class="rst-stat-cell">
          <div class="text-2xs text-muted">Dipilih</div>
          <div class="fw-bold text-sm mono tabular" id="rst-sum-item">0 item</div>
        </div>
        <div class="rst-stat-cell">
          <div class="text-2xs text-muted">Total Qty Order</div>
          <div class="fw-bold text-sm mono tabular" id="rst-sum-qty">0</div>
        </div>
        <div class="rst-stat-cell rst-stat-modal">
          <div class="text-2xs text-muted">Estimasi Modal (HPP)</div>
          <div class="fw-bold text-sm mono tabular" style="color: var(--primary);" id="rst-sum-modal">Rp 0</div>
        </div>
      </div>
      <div class="rst-filter-pills">
        <button type="button" class="btn btn-xs btn-primary" id="rst-f-semua">Semua (${semuaItem.length})</button>
        <button type="button" class="btn btn-xs btn-secondary" id="rst-f-habis">Habis Saja (${jumlahHabis})</button>
      </div>
    </div>

    <div class="rst-search-bar">
      <div class="input-group grow">
        <span class="input-icon">${ICONS.search}</span>
        <input type="search" class="input input-sm" id="rst-cari" placeholder="Filter nama barang atau SKU...">
      </div>
      <button type="button" class="btn btn-secondary btn-sm rst-toggle-btn" id="rst-toggle-all">Pilih / Lepas Semua</button>
    </div>

    <div class="card rst-list-card" id="rst-item-list"></div>
  `;

  root.querySelector('#rst-supplier')?.addEventListener('change', (e) => {
    supplierIdAktif = e.target.value || '';
  });
  root.querySelector('#rst-catatan')?.addEventListener('input', (e) => {
    catatanPo = e.target.value || '';
  });
  root.querySelector('#rst-cari')?.addEventListener('input', (e) => {
    queryCari = e.target.value || '';
    renderDaftar();
  });

  const btnFSemua = root.querySelector('#rst-f-semua');
  const btnFHabis = root.querySelector('#rst-f-habis');
  btnFSemua?.addEventListener('click', () => {
    filterMode = 'semua';
    btnFSemua.classList.replace('btn-secondary', 'btn-primary');
    btnFHabis?.classList.replace('btn-primary', 'btn-secondary');
    renderDaftar();
  });
  btnFHabis?.addEventListener('click', () => {
    filterMode = 'habis';
    btnFHabis.classList.replace('btn-secondary', 'btn-primary');
    btnFSemua?.classList.replace('btn-primary', 'btn-secondary');
    renderDaftar();
  });

  root.querySelector('#rst-toggle-all')?.addEventListener('click', () => {
    const visible = getFilteredItems();
    const allChecked = visible.length > 0 && visible.every((x) => x.selected);
    visible.forEach((x) => { x.selected = !allChecked; });
    renderDaftar();
  });

  const buatTeksAktif = () => {
    const dipilih = getSelectedItems();
    if (dipilih.length === 0) {
      showToast('Pilih minimal 1 barang untuk dipesan.', 'warning');
      return null;
    }
    const sup = daftarSupplier.find((s) => s.id === supplierIdAktif) || null;
    return {
      sup,
      teks: susunTeksPoSupplier({
        tokoNama,
        tokoAlamat,
        supplier: sup,
        itemsDipilih: dipilih,
        catatan: catatanPo.trim()
      })
    };
  };

  btnSalin?.addEventListener('click', async () => {
    const hasil = buatTeksAktif();
    if (!hasil) return;
    try {
      await navigator.clipboard.writeText(hasil.teks);
      showToast('Daftar PO restock berhasil disalin!', 'success');
    } catch (_) {
      showToast('Gagal menyalin otomatis. Gunakan tombol Kirim PO ke WA Supplier.', 'warning');
    }
  });

  btnKirimWa?.addEventListener('click', () => {
    const hasil = buatTeksAktif();
    if (!hasil) return;
    const waNum = hasil.sup && hasil.sup.hp ? normalisasiHpWa(hasil.sup.hp) : '';
    const url = waNum
      ? `https://wa.me/${waNum}?text=${encodeURIComponent(hasil.teks)}`
      : `https://wa.me/?text=${encodeURIComponent(hasil.teks)}`;
    bukaTautanEksternal(url);
  });

  renderDaftar();
}
