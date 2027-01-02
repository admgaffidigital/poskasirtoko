/**
 * landing-cms-admin.js — Tab "Kelola Landing Page" di Panel Super Admin (#/lisensi-admin)
 * 4 Sub-Tab terpadu untuk mengatur seluruh isi beranda gaffidigitalpos.com tanpa menyentuh kode:
 *  1. Panduan Mockup HP (CRUD + Upload Screenshot HP WebP + Live Preview Frame Mockup HP)
 *  2. Apa Kata Mereka / Pelanggan Pengguna (CRUD + Upload Foto Toko/Logo + Rating 1-5 + Testimoni)
 *  3. Teks Beranda, Hero, Demo, Founder & Sakelar Seksi
 *  4. Daftar FAQ Beranda (Tambah, Edit, Hapus & Simpan)
 */

import { ICONS, showToast, showModal, showConfirm } from '../utils/ui.js';
import { renderSkeleton } from '../utils/dom.js';
import { escapeHtml } from '../utils/format.js';

function kompresGambarLanding(file, maxSide = 900) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxSide || h > maxSide) {
          if (w >= h) { h = Math.round((h * maxSide) / w); w = maxSide; }
          else { w = Math.round((w * maxSide) / h); h = maxSide; }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/webp', 0.82);
        let mimeType = 'image/webp';
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.84);
          mimeType = 'image/jpeg';
        }
        resolve({ base64: dataUrl, mimeType });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function renderBintangRating(rating = 5) {
  const n = Math.max(1, Math.min(5, Number(rating) || 5));
  return `${'&#9733;'.repeat(n)}${'&#9734;'.repeat(5 - n)}`;
}

export function renderLandingCmsPanel(body, { state, callAdmin, tanganiErrAdmin, reloadLandingCms, openPreviewBeranda }) {
  const cms = state.landingCms;
  const sub = cms.subTab || 'guides'; // 'guides' | 'customers' | 'texts' | 'faqs'
  const cfg = cms.config || {};
  const sections = (cfg.sections && typeof cfg.sections === 'object') ? cfg.sections : {};
  const faqs = Array.isArray(cfg.faqs) ? cfg.faqs : [];

  body.innerHTML = `
    <div class="stack" style="gap: var(--sp-3);">
      <div class="card card-body stack" style="gap: var(--sp-3);">
        <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
          <div>
            <div class="fw-bold text-sm">Pengelola Konten Beranda (gaffidigitalpos.com)</div>
            <div class="text-xs text-muted">Setiap perubahan langsung tayang di halaman utama tanpa perlu deploy ulang.</div>
          </div>
          <div class="row" style="gap: 6px; flex-wrap: wrap;">
            <button type="button" class="btn btn-secondary btn-xs" id="btn-cms-open-live">
              ${ICONS.arrowUpRight}
              <span>Lihat Beranda Aktif</span>
            </button>
            <button type="button" class="btn btn-secondary btn-xs" id="btn-cms-refresh">
              ${ICONS.refresh}
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        <div class="row" style="gap: 6px; flex-wrap: wrap;">
          <button type="button" class="btn btn-xs ${sub === 'guides' ? 'btn-primary' : 'btn-secondary'}" data-cms-sub="guides">
            ${ICONS.smartphone}
            <span>Panduan Layar HP (${cms.guides.length})</span>
          </button>
          <button type="button" class="btn btn-xs ${sub === 'customers' ? 'btn-primary' : 'btn-secondary'}" data-cms-sub="customers">
            ${ICONS.users}
            <span>Apa Kata Mereka (${cms.customers.length})</span>
          </button>
          <button type="button" class="btn btn-xs ${sub === 'texts' ? 'btn-primary' : 'btn-secondary'}" data-cms-sub="texts">
            ${ICONS.edit}
            <span>Teks Utama, Profil &amp; Seksi</span>
          </button>
          <button type="button" class="btn btn-xs ${sub === 'faqs' ? 'btn-primary' : 'btn-secondary'}" data-cms-sub="faqs">
            ${ICONS.info}
            <span>FAQ Beranda (${faqs.length})</span>
          </button>
        </div>
      </div>

      <div id="cms-sub-body">
        ${cms.loading ? renderSkeleton('table', 4) : ''}
      </div>
    </div>
  `;

  body.querySelector('#btn-cms-open-live')?.addEventListener('click', () => openPreviewBeranda());
  body.querySelector('#btn-cms-refresh')?.addEventListener('click', () => reloadLandingCms());
  body.querySelectorAll('[data-cms-sub]').forEach((b) => {
    b.addEventListener('click', () => {
      cms.subTab = b.dataset.cmsSub;
      renderLandingCmsPanel(body, { state, callAdmin, tanganiErrAdmin, reloadLandingCms, openPreviewBeranda });
    });
  });

  if (cms.loading) return;
  const subBody = body.querySelector('#cms-sub-body');
  if (!subBody) return;

  /* ========================================================================
     SUB-TAB 1: PANDUAN MOCKUP HP
     ======================================================================== */
  if (sub === 'guides') {
    subBody.innerHTML = `
      <div class="card card-body stack" style="gap: var(--sp-3);">
        <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
          <div>
            <div class="fw-bold text-sm">Panduan Penggunaan dengan Frame Mockup HP Otomatis</div>
            <div class="text-xs text-muted">Unggah screenshot layar HP polos — otomatis tampil di dalam frame HP modern beserta langkah panduan bernomor di sampingnya.</div>
          </div>
          <button type="button" class="btn btn-primary btn-xs" id="btn-cms-add-guide">
            ${ICONS.plus}
            <span>Tambah Panduan HP</span>
          </button>
        </div>

        ${!cms.guides.length ? `
          <div class="empty-state" style="padding: var(--sp-8) var(--sp-4);">
            <div class="empty-state-icon">${ICONS.smartphone}</div>
            <div class="empty-state-title">Belum Ada Panduan</div>
            <div class="empty-state-desc">Tambahkan panduan pertama seperti Cara Daftar &amp; Login atau Transaksi Kasir.</div>
          </div>
        ` : `
          <div class="stack" style="gap: var(--sp-2);">
            ${cms.guides.map((g, idx) => {
              const steps = Array.isArray(g.langkah) ? g.langkah : [];
              return `
                <div class="card card-body row-between items-center" style="gap: var(--sp-3); padding: var(--sp-3); flex-wrap: wrap;">
                  <div class="row items-center" style="gap: var(--sp-3); flex: 1; min-width: 220px;">
                    <div style="width: 44px; height: 78px; padding: 3px; border-radius: 10px; border: 2px solid var(--slate-700); background: var(--slate-900); overflow: hidden; display: grid; place-items: center; flex-shrink: 0;">
                      <div style="width: 100%; height: 100%; border-radius: 6px; background: var(--surface-2); overflow: hidden; display: grid; place-items: center;">
                        ${g.foto_url
                          ? `<img src="${escapeHtml(g.foto_url)}" alt="${escapeHtml(g.judul)}" style="width: 100%; height: 100%; object-fit: cover; object-position: top;">`
                          : `<span style="color: var(--text-muted);">${ICONS.smartphone}</span>`
                        }
                      </div>
                    </div>
                    <div style="min-width: 0; flex: 1;">
                      <div class="row items-center" style="gap: 6px; flex-wrap: wrap;">
                        <span class="badge badge-primary badge-xs">#${idx + 1}</span>
                        <span class="badge badge-secondary badge-xs">${escapeHtml(g.kategori)}</span>
                        ${g.aktif ? '<span class="badge badge-success badge-xs">Aktif</span>' : '<span class="badge badge-danger badge-xs">Disembunyikan</span>'}
                        ${g.foto_url ? '<span class="badge badge-info badge-xs">Screenshot Terpasang</span>' : '<span class="badge badge-warning badge-xs">Belum Ada Screenshot</span>'}
                      </div>
                      <div class="fw-bold text-sm" style="margin-top: 4px;">${escapeHtml(g.judul)}</div>
                      <div class="text-xs text-muted">${steps.length} langkah panduan • Urutan: ${g.urutan}</div>
                    </div>
                  </div>
                  <div class="row" style="gap: 6px;">
                    <button type="button" class="btn btn-secondary btn-xs" data-gd-edit="${escapeHtml(g.id)}">${ICONS.edit}<span>Ubah &amp; Unggah</span></button>
                    <button type="button" class="btn btn-danger btn-xs" data-gd-del="${escapeHtml(g.id)}">${ICONS.trash}<span>Hapus</span></button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;

    subBody.querySelector('#btn-cms-add-guide')?.addEventListener('click', () => bukaModalGuide(null));
    subBody.querySelectorAll('[data-gd-edit]').forEach((b) => {
      b.addEventListener('click', () => {
        const item = cms.guides.find((x) => x.id === b.dataset.gdEdit);
        if (item) bukaModalGuide(item);
      });
    });
    subBody.querySelectorAll('[data-gd-del]').forEach((b) => {
      b.addEventListener('click', async () => {
        const item = cms.guides.find((x) => x.id === b.dataset.gdDel);
        if (!item) return;
        const ok = await showConfirm({
          title: `Hapus Panduan "${item.judul}"?`,
          message: 'Panduan ini akan dihapus permanen dari Beranda Landing Page.',
          confirmText: 'Ya, Hapus',
          danger: true
        });
        if (!ok) return;
        try {
          const res = await callAdmin('superAdmin.landing.deleteGuide', { id: item.id });
          showToast(res.pesan || 'Panduan dihapus.', 'success');
          reloadLandingCms();
        } catch (err) { tanganiErrAdmin(err); }
      });
    });
  }

  /* ========================================================================
     SUB-TAB 2: APA KATA MEREKA (PELANGGAN / TOKO PENGGUNA)
     ======================================================================== */
  if (sub === 'customers') {
    subBody.innerHTML = `
      <div class="card card-body stack" style="gap: var(--sp-3);">
        <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
          <div>
            <div class="fw-bold text-sm">Apa Kata Mereka — Daftar Toko Pengguna GAFFI DIGITAL POS</div>
            <div class="text-xs text-muted">Tampilkan foto toko, nama pemilik, kota, rating bintang, &amp; testimoni nyata pengguna untuk meningkatkan kepercayaan calon pelanggan.</div>
          </div>
          <button type="button" class="btn btn-primary btn-xs" id="btn-cms-add-cust">
            ${ICONS.plus}
            <span>Tambah Testimoni Toko</span>
          </button>
        </div>

        ${!cms.customers.length ? `
          <div class="empty-state" style="padding: var(--sp-8) var(--sp-4);">
            <div class="empty-state-icon">${ICONS.users}</div>
            <div class="empty-state-title">Belum Ada Testimoni Pelanggan</div>
            <div class="empty-state-desc">Tambahkan contoh toko bangunan yang sudah menggunakan GAFFI DIGITAL POS.</div>
          </div>
        ` : `
          <div class="stack" style="gap: var(--sp-2);">
            ${cms.customers.map((c) => `
              <div class="card card-body row-between items-center" style="gap: var(--sp-3); padding: var(--sp-3); flex-wrap: wrap;">
                <div class="row items-center" style="gap: var(--sp-3); flex: 1; min-width: 240px;">
                  <div style="width: 56px; height: 56px; border-radius: var(--radius-md); border: 1px solid var(--border); background: var(--surface-2); overflow: hidden; display: grid; place-items: center; flex-shrink: 0;">
                    ${c.foto_url
                      ? `<img src="${escapeHtml(c.foto_url)}" alt="${escapeHtml(c.nama_toko)}" style="width: 100%; height: 100%; object-fit: cover;">`
                      : `<span style="color: var(--primary);">${ICONS.store}</span>`
                    }
                  </div>
                  <div style="min-width: 0; flex: 1;">
                    <div class="row items-center" style="gap: 6px; flex-wrap: wrap;">
                      <span class="fw-bold text-sm">${escapeHtml(c.nama_toko)}</span>
                      <span class="badge badge-primary badge-xs">${escapeHtml(c.badge || 'Pengguna Aktif')}</span>
                      <span class="text-xs" style="color: var(--warning);">${renderBintangRating(c.rating)}</span>
                      ${c.aktif ? '<span class="badge badge-success badge-xs">Aktif</span>' : '<span class="badge badge-danger badge-xs">Nonaktif</span>'}
                    </div>
                    <div class="text-xs text-muted">${escapeHtml(c.nama_pemilik || '-')} • ${escapeHtml(c.kota || '-')} • ${escapeHtml(c.bidang || '-')}</div>
                    <div class="text-xs" style="margin-top: 4px;">"${escapeHtml(c.testimoni || '')}"</div>
                  </div>
                </div>
                <div class="row" style="gap: 6px;">
                  <button type="button" class="btn btn-secondary btn-xs" data-cst-edit="${escapeHtml(c.id)}">${ICONS.edit}<span>Ubah</span></button>
                  <button type="button" class="btn btn-danger btn-xs" data-cst-del="${escapeHtml(c.id)}">${ICONS.trash}<span>Hapus</span></button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;

    subBody.querySelector('#btn-cms-add-cust')?.addEventListener('click', () => bukaModalCustomer(null));
    subBody.querySelectorAll('[data-cst-edit]').forEach((b) => {
      b.addEventListener('click', () => {
        const item = cms.customers.find((x) => x.id === b.dataset.cstEdit);
        if (item) bukaModalCustomer(item);
      });
    });
    subBody.querySelectorAll('[data-cst-del]').forEach((b) => {
      b.addEventListener('click', async () => {
        const item = cms.customers.find((x) => x.id === b.dataset.cstDel);
        if (!item) return;
        const ok = await showConfirm({
          title: `Hapus Testimoni "${item.nama_toko}"?`,
          message: 'Data testimoni ini akan dihapus dari seksi Apa Kata Mereka di beranda.',
          confirmText: 'Ya, Hapus',
          danger: true
        });
        if (!ok) return;
        try {
          const res = await callAdmin('superAdmin.landing.deleteCustomer', { id: item.id });
          showToast(res.pesan || 'Testimoni dihapus.', 'success');
          reloadLandingCms();
        } catch (err) { tanganiErrAdmin(err); }
      });
    });
  }

  /* ========================================================================
     SUB-TAB 3: TEKS BERANDA, HERO, PROFIL & SAKELAR SEKSI
     ======================================================================== */
  if (sub === 'texts') {
    const secItems = [
      { key: 'demo', label: 'Blok Coba Akun Demo' },
      { key: 'panduan', label: 'Panduan Mockup HP' },
      { key: 'pelanggan', label: 'Apa Kata Mereka (Pelanggan)' },
      { key: 'addon', label: 'Etalase Add-On & Alat Kasir' },
      { key: 'banding', label: 'Perbandingan Cara Lama vs GAFFI' },
      { key: 'fitur', label: '8 Pilar Fitur Lengkap' },
      { key: 'langkah', label: '3 Langkah Mulai Cepat' },
      { key: 'harga', label: 'Pilihan Paket Harga' },
      { key: 'founder', label: 'Profil Owner / Pengembang' },
      { key: 'faq', label: 'Pertanyaan Umum (FAQ)' }
    ];

    subBody.innerHTML = `
      <form id="form-cms-config" class="card card-body stack" style="gap: var(--sp-3);">
        <div class="fw-bold text-sm">1. Bagian Pembuka Utama &amp; Kontak WhatsApp</div>
        <div class="grid-2" style="gap: var(--sp-2);">
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Label Atas Pembuka</label>
            <input type="text" class="input" name="hero_badge" value="${escapeHtml(cfg.hero_badge || '')}">
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Nomor WhatsApp Admin (format 628xxx)</label>
            <input type="text" class="input mono" name="wa_admin" value="${escapeHtml(cfg.wa_admin || '6285733242474')}">
          </div>
        </div>
        <div class="field" style="margin-bottom: 0;">
          <label class="field-label">Judul Utama Beranda <span class="wajib">*</span></label>
          <input type="text" class="input" name="hero_title" value="${escapeHtml(cfg.hero_title || '')}" required>
        </div>
        <div class="field" style="margin-bottom: 0;">
          <label class="field-label">Deskripsi Sub-Judul Utama</label>
          <textarea class="input" name="hero_lead" rows="3">${escapeHtml(cfg.hero_lead || '')}</textarea>
        </div>

        <div class="divider"></div>
        <div class="fw-bold text-sm">2. Pengaturan Blok Akun Demo</div>
        <div class="grid-2" style="gap: var(--sp-2);">
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Kode Toko Demo</label>
            <input type="text" class="input mono uppercase" name="demo_kode" value="${escapeHtml(cfg.demo_kode || 'TB-AKUNDEMO')}">
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Nama Toko Demo</label>
            <input type="text" class="input" name="demo_nama_toko" value="${escapeHtml(cfg.demo_nama_toko || 'TB. DEMO POS KASIR')}">
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Username Demo</label>
            <input type="text" class="input mono" name="demo_username" value="${escapeHtml(cfg.demo_username || 'demo')}">
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">PIN Demo</label>
            <input type="text" class="input mono" name="demo_pin" value="${escapeHtml(cfg.demo_pin || '123456')}">
          </div>
        </div>

        <div class="divider"></div>
        <div class="fw-bold text-sm">3. Profil Pengembang / Owner &amp; CTA Penutup</div>
        <div class="grid-2" style="gap: var(--sp-2);">
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Nama Pengembang</label>
            <input type="text" class="input" name="founder_nama" value="${escapeHtml(cfg.founder_nama || '')}">
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Nama Toko Pengembang</label>
            <input type="text" class="input" name="founder_toko" value="${escapeHtml(cfg.founder_toko || '')}">
          </div>
        </div>
        <div class="field" style="margin-bottom: 0;">
          <label class="field-label">Alamat Toko Pengembang</label>
          <input type="text" class="input" name="founder_alamat" value="${escapeHtml(cfg.founder_alamat || '')}">
        </div>
        <div class="field" style="margin-bottom: 0;">
          <label class="field-label">Kutipan Pesan Pengembang</label>
          <textarea class="input" name="founder_pesan" rows="3">${escapeHtml(cfg.founder_pesan || '')}</textarea>
        </div>

        <div class="grid-2" style="gap: var(--sp-2);">
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Badge CTA Penutup</label>
            <input type="text" class="input" name="cta_badge" value="${escapeHtml(cfg.cta_badge || '')}">
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Judul CTA Penutup</label>
            <input type="text" class="input" name="cta_title" value="${escapeHtml(cfg.cta_title || '')}">
          </div>
        </div>
        <div class="field" style="margin-bottom: 0;">
          <label class="field-label">Deskripsi CTA Penutup</label>
          <textarea class="input" name="cta_desc" rows="2">${escapeHtml(cfg.cta_desc || '')}</textarea>
        </div>

        <div class="divider"></div>
        <div class="fw-bold text-sm">4. Sakelar Tampil / Sembunyi Seksi di Beranda</div>
        <div class="grid-2" style="gap: 8px;">
          ${secItems.map((s) => `
            <label class="row items-center" style="gap: 8px; padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--surface-2); cursor: pointer;">
              <input type="checkbox" name="sec_${s.key}" ${sections[s.key] !== false ? 'checked' : ''}>
              <span class="text-xs fw-semibold">${escapeHtml(s.label)}</span>
            </label>
          `).join('')}
        </div>

        <button type="submit" class="btn btn-primary btn-block" id="btn-cms-save-cfg">
          ${ICONS.check}
          <span>Simpan Semua Teks &amp; Pengaturan Beranda</span>
        </button>
      </form>
    `;

    subBody.querySelector('#form-cms-config')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const btn = subBody.querySelector('#btn-cms-save-cfg');
      btn.disabled = true;
      try {
        const secPayload = {};
        secItems.forEach((s) => { secPayload[s.key] = fd.get(`sec_${s.key}`) === 'on'; });
        const res = await callAdmin('superAdmin.landing.saveConfig', {
          hero_badge: String(fd.get('hero_badge') || '').trim(),
          hero_title: String(fd.get('hero_title') || '').trim(),
          hero_lead: String(fd.get('hero_lead') || '').trim(),
          wa_admin: String(fd.get('wa_admin') || '').trim(),
          demo_kode: String(fd.get('demo_kode') || '').trim().toUpperCase(),
          demo_nama_toko: String(fd.get('demo_nama_toko') || '').trim(),
          demo_username: String(fd.get('demo_username') || '').trim(),
          demo_pin: String(fd.get('demo_pin') || '').trim(),
          founder_nama: String(fd.get('founder_nama') || '').trim(),
          founder_toko: String(fd.get('founder_toko') || '').trim(),
          founder_alamat: String(fd.get('founder_alamat') || '').trim(),
          founder_pesan: String(fd.get('founder_pesan') || '').trim(),
          cta_badge: String(fd.get('cta_badge') || '').trim(),
          cta_title: String(fd.get('cta_title') || '').trim(),
          cta_desc: String(fd.get('cta_desc') || '').trim(),
          sections: secPayload
        });
        if (res.config) cms.config = res.config;
        showToast(res.pesan || 'Konten Beranda disimpan & langsung tayang!', 'success');
      } catch (err) { tanganiErrAdmin(err); }
      finally { btn.disabled = false; }
    });
  }

  /* ========================================================================
     SUB-TAB 4: FAQ BERANDA
     ======================================================================== */
  if (sub === 'faqs') {
    subBody.innerHTML = `
      <div class="card card-body stack" style="gap: var(--sp-3);">
        <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
          <div>
            <div class="fw-bold text-sm">Pertanyaan yang Sering Ditanyakan (FAQ)</div>
            <div class="text-xs text-muted">Tambah, ubah, atau hapus daftar FAQ yang tampil di bagian bawah beranda.</div>
          </div>
          <button type="button" class="btn btn-primary btn-xs" id="btn-cms-add-faq">
            ${ICONS.plus}
            <span>Tambah FAQ</span>
          </button>
        </div>

        <div class="stack" style="gap: var(--sp-2);">
          ${faqs.map((f, idx) => `
            <div class="card card-body stack" style="gap: 6px; padding: var(--sp-3);">
              <div class="row-between items-center" style="gap: 8px; flex-wrap: wrap;">
                <div class="fw-bold text-xs">${idx + 1}. ${escapeHtml(f.tanya)}</div>
                <div class="row" style="gap: 6px;">
                  <button type="button" class="btn btn-secondary btn-xs" data-faq-edit="${idx}">${ICONS.edit}<span>Ubah</span></button>
                  <button type="button" class="btn btn-danger btn-xs" data-faq-del="${idx}">${ICONS.trash}<span>Hapus</span></button>
                </div>
              </div>
              <div class="text-xs text-muted">${escapeHtml(f.jawab)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    const simpanFaqs = async (nextFaqs) => {
      try {
        const res = await callAdmin('superAdmin.landing.saveConfig', { faqs: nextFaqs });
        if (res.config) cms.config = res.config;
        showToast('Daftar FAQ Beranda diperbarui!', 'success');
        renderLandingCmsPanel(body, { state, callAdmin, tanganiErrAdmin, reloadLandingCms, openPreviewBeranda });
      } catch (err) { tanganiErrAdmin(err); }
    };

    const bukaModalFaq = (editIdx) => {
      const cur = editIdx >= 0 ? faqs[editIdx] : { tanya: '', jawab: '' };
      const modal = showModal({
        title: editIdx >= 0 ? 'Ubah FAQ Beranda' : 'Tambah FAQ Beranda',
        size: 'md',
        body: `
          <form id="form-cms-faq" class="stack" style="gap: var(--sp-3);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Pertanyaan <span class="wajib">*</span></label>
              <input type="text" class="input" name="tanya" value="${escapeHtml(cur.tanya || '')}" required>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Jawaban <span class="wajib">*</span></label>
              <textarea class="input" name="jawab" rows="4" required>${escapeHtml(cur.jawab || '')}</textarea>
            </div>
            <button type="submit" class="btn btn-primary btn-block">${ICONS.check}<span>Simpan FAQ</span></button>
          </form>
        `
      });
      modal.el.querySelector('#form-cms-faq')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const item = { tanya: String(fd.get('tanya') || '').trim(), jawab: String(fd.get('jawab') || '').trim() };
        const next = [...faqs];
        if (editIdx >= 0) next[editIdx] = item;
        else next.push(item);
        modal.close();
        await simpanFaqs(next);
      });
    };

    subBody.querySelector('#btn-cms-add-faq')?.addEventListener('click', () => bukaModalFaq(-1));
    subBody.querySelectorAll('[data-faq-edit]').forEach((b) => {
      b.addEventListener('click', () => bukaModalFaq(Number(b.dataset.faqEdit)));
    });
    subBody.querySelectorAll('[data-faq-del]').forEach((b) => {
      b.addEventListener('click', async () => {
        const idx = Number(b.dataset.faqDel);
        const ok = await showConfirm({ title: 'Hapus FAQ ini?', message: faqs[idx]?.tanya || '', confirmText: 'Hapus', danger: true });
        if (!ok) return;
        await simpanFaqs(faqs.filter((_, i) => i !== idx));
      });
    });
  }

  /* ========================================================================
     MODAL TAMBAH / EDIT PANDUAN MOCKUP HP
     ======================================================================== */
  function bukaModalGuide(existing) {
    const isEdit = Boolean(existing && existing.id);
    let currentFoto = existing?.foto_url || '';
    const langkahText = Array.isArray(existing?.langkah) ? existing.langkah.join('\n') : '';

    const modal = showModal({
      title: isEdit ? `Ubah Panduan: ${existing.judul}` : 'Tambah Panduan Layar HP Baru',
      size: 'lg',
      body: `
        <form id="form-cms-guide" class="stack" style="gap: var(--sp-3);">
          <div class="row items-center" style="gap: var(--sp-4); padding: var(--sp-3); background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-md); flex-wrap: wrap;">
            <!-- Live Preview Mini Frame Mockup HP -->
            <div style="width: 112px; padding: 6px; border-radius: 18px; background: var(--slate-900); border: 2px solid var(--slate-700); flex-shrink: 0; margin: 0 auto;">
              <div style="width: 34px; height: 4px; border-radius: 99px; background: var(--slate-700); margin: 0 auto 5px;"></div>
              <div id="cms-gd-phone-prev" style="aspect-ratio: 9 / 18.5; border-radius: 12px; background: var(--surface); overflow: hidden; display: grid; place-items: center;">
                ${currentFoto
                  ? `<img src="${escapeHtml(currentFoto)}" alt="Preview HP" style="width: 100%; height: 100%; object-fit: cover; object-position: top;">`
                  : `<span style="color: var(--text-muted);">${ICONS.smartphone}</span>`
                }
              </div>
            </div>

            <div class="stack" style="gap: 6px; flex: 1; min-width: 220px;">
              <div class="fw-bold text-xs">Screenshot Layar HP (Otomatis Masuk Frame Mockup HP!)</div>
              <div class="text-2xs text-muted">Cukup upload tangkapan layar HP biasa — otomatis dikompres WebP tajam &amp; dibungkus frame smartphone di beranda.</div>
              <div class="row" style="gap: 6px; flex-wrap: wrap;">
                <label class="btn btn-primary btn-xs" style="cursor: pointer;">
                  ${ICONS.upload}
                  <span>Unggah Tangkapan Layar HP</span>
                  <input type="file" id="inp-cms-gd-file" accept="image/*" style="display: none;">
                </label>
                <button type="button" class="btn btn-ghost btn-xs text-danger" id="btn-cms-gd-clear" style="${currentFoto ? '' : 'display: none;'}">Hapus Gambar</button>
              </div>
              <div class="text-2xs text-muted" id="cms-gd-foto-st">${currentFoto ? 'Screenshot siap ditampilkan dalam frame HP.' : 'Belum ada screenshot terpasang.'}</div>
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Label / Tahap Panduan <span class="wajib">*</span></label>
              <input type="text" class="input" name="kategori" value="${escapeHtml(existing?.kategori || 'Langkah 01 • Mulai Cepat')}" placeholder="Contoh: Langkah 01 • Cara Login" required>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Urutan Tampil (Kecil = Pertama)</label>
              <input type="number" min="1" max="9999" class="input mono" name="urutan" value="${existing?.urutan ?? 50}">
            </div>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Judul Panduan <span class="wajib">*</span></label>
            <input type="text" class="input" name="judul" value="${escapeHtml(existing?.judul || '')}" placeholder="Contoh: Cara Daftar &amp; Login Kasir Pertama Kali" required>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Ringkasan Singkat</label>
            <input type="text" class="input" name="ringkasan" value="${escapeHtml(existing?.ringkasan || '')}" placeholder="Penjelasan singkat 1-2 kalimat tentang panduan ini">
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Langkah-Langkah Panduan (1 baris = 1 nomor langkah)</label>
            <textarea class="input" name="langkah" rows="5" placeholder="Buka aplikasi lalu klik Masuk Kasir&#10;Masukkan Kode Toko Anda&#10;Isi Username &amp; PIN 6 digit lalu klik Masuk">${escapeHtml(langkahText)}</textarea>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Kotak Tips Tambahan (Opsional)</label>
            <input type="text" class="input" name="tips" value="${escapeHtml(existing?.tips || '')}" placeholder="Tips praktis agar kasir makin cepat...">
          </div>

          <label class="row items-center" style="gap: 8px; cursor: pointer;">
            <input type="checkbox" name="aktif" ${existing?.aktif !== false ? 'checked' : ''}>
            <span class="text-xs fw-semibold">Tampilkan Panduan Ini di Beranda</span>
          </label>

          <button type="submit" class="btn btn-primary btn-block" id="btn-cms-gd-save">
            ${ICONS.check}
            <span>${isEdit ? 'Simpan Perubahan Panduan' : 'Tambahkan Panduan ke Beranda'}</span>
          </button>
        </form>
      `
    });

    const prevEl = modal.el.querySelector('#cms-gd-phone-prev');
    const stEl = modal.el.querySelector('#cms-gd-foto-st');
    const clrBtn = modal.el.querySelector('#btn-cms-gd-clear');

    modal.el.querySelector('#inp-cms-gd-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (stEl) stEl.textContent = 'Mengompres & mengunggah screenshot HP ke Cloud...';
      try {
        const { base64, mimeType } = await kompresGambarLanding(file, 960);
        const judul = modal.el.querySelector('input[name="judul"]')?.value || 'panduan';
        const res = await callAdmin('superAdmin.landing.uploadFoto', { base64, mimeType, tipe: 'guide', nama: judul, old_url: currentFoto });
        currentFoto = res.url || '';
        if (prevEl && currentFoto) prevEl.innerHTML = `<img src="${escapeHtml(currentFoto)}" alt="Preview HP" style="width: 100%; height: 100%; object-fit: cover; object-position: top;">`;
        if (clrBtn) clrBtn.style.display = '';
        if (stEl) stEl.textContent = 'Screenshot HP terunggah tajam! Klik Simpan untuk mempublikasikan.';
      } catch (err) {
        if (stEl) stEl.textContent = err?.message || 'Gagal upload screenshot.';
        showToast(err?.message || 'Gagal upload screenshot.', 'error');
      } finally { e.target.value = ''; }
    });

    clrBtn?.addEventListener('click', () => {
      currentFoto = '';
      if (prevEl) prevEl.innerHTML = `<span style="color: var(--text-muted);">${ICONS.smartphone}</span>`;
      clrBtn.style.display = 'none';
      if (stEl) stEl.textContent = 'Screenshot dihapus (klik Simpan untuk menerapkan).';
    });

    modal.el.querySelector('#form-cms-guide')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const btn = modal.el.querySelector('#btn-cms-gd-save');
      btn.disabled = true;
      try {
        const res = await callAdmin('superAdmin.landing.saveGuide', {
          id: existing?.id || '',
          kategori: String(fd.get('kategori') || '').trim(),
          judul: String(fd.get('judul') || '').trim(),
          ringkasan: String(fd.get('ringkasan') || '').trim(),
          langkah: String(fd.get('langkah') || ''),
          tips: String(fd.get('tips') || '').trim(),
          urutan: Number(fd.get('urutan') || 50),
          foto_url: currentFoto,
          aktif: fd.get('aktif') === 'on'
        });
        modal.close();
        showToast(res.pesan || 'Panduan disimpan!', 'success');
        reloadLandingCms();
      } catch (err) { tanganiErrAdmin(err); btn.disabled = false; }
    });
  }

  /* ========================================================================
     MODAL TAMBAH / EDIT TESTIMONI PELANGGAN ("APA KATA MEREKA")
     ======================================================================== */
  function bukaModalCustomer(existing) {
    const isEdit = Boolean(existing && existing.id);
    let currentFoto = existing?.foto_url || '';

    const modal = showModal({
      title: isEdit ? `Edit Testimoni: ${existing.nama_toko}` : 'Tambah Showcase Toko Pengguna (Apa Kata Mereka)',
      size: 'md',
      body: `
        <form id="form-cms-cust" class="stack" style="gap: var(--sp-3);">
          <div class="row items-center" style="gap: var(--sp-3); padding: var(--sp-3); background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-md); flex-wrap: wrap;">
            <div id="cms-cst-prev" style="width: 68px; height: 68px; border-radius: var(--radius-md); border: 1px solid var(--border); background: var(--surface); overflow: hidden; display: grid; place-items: center; flex-shrink: 0;">
              ${currentFoto
                ? `<img src="${escapeHtml(currentFoto)}" alt="Foto Toko" style="width: 100%; height: 100%; object-fit: cover;">`
                : `<span style="color: var(--primary);">${ICONS.store}</span>`
              }
            </div>
            <div class="stack" style="gap: 6px; flex: 1; min-width: 180px;">
              <div class="fw-bold text-xs">Foto Toko / Pemilik / Logo (Opsional)</div>
              <div class="row" style="gap: 6px; flex-wrap: wrap;">
                <label class="btn btn-secondary btn-xs" style="cursor: pointer;">
                  ${ICONS.upload}
                  <span>Unggah Foto Toko</span>
                  <input type="file" id="inp-cms-cst-file" accept="image/*" style="display: none;">
                </label>
                <button type="button" class="btn btn-ghost btn-xs text-danger" id="btn-cms-cst-clear" style="${currentFoto ? '' : 'display: none;'}">Hapus</button>
              </div>
              <div class="text-2xs text-muted" id="cms-cst-st">${currentFoto ? 'Foto terpasang di Cloud Storage.' : 'Otomatis dikompres WebP 640px.'}</div>
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Nama Toko Pengguna <span class="wajib">*</span></label>
              <input type="text" class="input" name="nama_toko" value="${escapeHtml(existing?.nama_toko || '')}" placeholder="Contoh: TB. Sumber Rejeki" required>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Nama Pemilik / Narasumber</label>
              <input type="text" class="input" name="nama_pemilik" value="${escapeHtml(existing?.nama_pemilik || '')}" placeholder="Contoh: H. Budi Santoso">
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Kota / Wilayah</label>
              <input type="text" class="input" name="kota" value="${escapeHtml(existing?.kota || '')}" placeholder="Contoh: Kediri, Jawa Timur">
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Bidang Usaha</label>
              <input type="text" class="input" name="bidang" value="${escapeHtml(existing?.bidang || 'Toko Bangunan & Material')}">
            </div>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Testimoni / Apa Kata Mereka <span class="wajib">*</span></label>
            <textarea class="input" name="testimoni" rows="3" placeholder="Cerita nyata manfaat yang dirasakan setelah memakai GAFFI DIGITAL POS..." required>${escapeHtml(existing?.testimoni || '')}</textarea>
          </div>

          <div class="grid-3" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Rating Bintang</label>
              <select class="select" name="rating">
                ${[5, 4, 3, 2, 1].map((r) => `<option value="${r}" ${(existing?.rating ?? 5) === r ? 'selected' : ''}>${r} Bintang</option>`).join('')}
              </select>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Badge Label</label>
              <input type="text" class="input" name="badge" value="${escapeHtml(existing?.badge || 'Pengguna Bisnis Pro')}">
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Urutan</label>
              <input type="number" min="1" max="9999" class="input mono" name="urutan" value="${existing?.urutan ?? 50}">
            </div>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Kode Toko untuk Tombol "Lihat Katalog" (Opsional)</label>
            <input type="text" class="input mono uppercase" name="kode_toko" value="${escapeHtml(existing?.kode_toko || '')}" placeholder="Kosongkan jika tidak ingin menampilkan tombol katalog">
          </div>

          <label class="row items-center" style="gap: 8px; cursor: pointer;">
            <input type="checkbox" name="aktif" ${existing?.aktif !== false ? 'checked' : ''}>
            <span class="text-xs fw-semibold">Tampilkan di Seksi Apa Kata Mereka</span>
          </label>

          <button type="submit" class="btn btn-primary btn-block" id="btn-cms-cst-save">
            ${ICONS.check}
            <span>${isEdit ? 'Simpan Perubahan' : 'Tambahkan Testimoni Toko'}</span>
          </button>
        </form>
      `
    });

    const prevEl = modal.el.querySelector('#cms-cst-prev');
    const stEl = modal.el.querySelector('#cms-cst-st');
    const clrBtn = modal.el.querySelector('#btn-cms-cst-clear');

    modal.el.querySelector('#inp-cms-cst-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (stEl) stEl.textContent = 'Mengompres & mengunggah foto toko...';
      try {
        const { base64, mimeType } = await kompresGambarLanding(file, 640);
        const nama = modal.el.querySelector('input[name="nama_toko"]')?.value || 'toko';
        const res = await callAdmin('superAdmin.landing.uploadFoto', { base64, mimeType, tipe: 'customer', nama, old_url: currentFoto });
        currentFoto = res.url || '';
        if (prevEl && currentFoto) prevEl.innerHTML = `<img src="${escapeHtml(currentFoto)}" alt="Foto Toko" style="width: 100%; height: 100%; object-fit: cover;">`;
        if (clrBtn) clrBtn.style.display = '';
        if (stEl) stEl.textContent = 'Foto toko berhasil diunggah!';
      } catch (err) {
        if (stEl) stEl.textContent = err?.message || 'Gagal upload foto.';
        showToast(err?.message || 'Gagal upload foto.', 'error');
      } finally { e.target.value = ''; }
    });

    clrBtn?.addEventListener('click', () => {
      currentFoto = '';
      if (prevEl) prevEl.innerHTML = `<span style="color: var(--primary);">${ICONS.store}</span>`;
      clrBtn.style.display = 'none';
      if (stEl) stEl.textContent = 'Foto dihapus (klik Simpan untuk menerapkan).';
    });

    modal.el.querySelector('#form-cms-cust')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const btn = modal.el.querySelector('#btn-cms-cst-save');
      btn.disabled = true;
      try {
        const res = await callAdmin('superAdmin.landing.saveCustomer', {
          id: existing?.id || '',
          nama_toko: String(fd.get('nama_toko') || '').trim(),
          nama_pemilik: String(fd.get('nama_pemilik') || '').trim(),
          kota: String(fd.get('kota') || '').trim(),
          bidang: String(fd.get('bidang') || '').trim(),
          testimoni: String(fd.get('testimoni') || '').trim(),
          rating: Number(fd.get('rating') || 5),
          badge: String(fd.get('badge') || '').trim(),
          kode_toko: String(fd.get('kode_toko') || '').trim().toUpperCase(),
          urutan: Number(fd.get('urutan') || 50),
          foto_url: currentFoto,
          aktif: fd.get('aktif') === 'on'
        });
        modal.close();
        showToast(res.pesan || 'Testimoni disimpan!', 'success');
        reloadLandingCms();
      } catch (err) { tanganiErrAdmin(err); btn.disabled = false; }
    });
  }
}
