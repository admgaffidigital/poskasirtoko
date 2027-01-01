/**
 * tentang.js — Modul Tentang Aplikasi, Syarat & Ketentuan, & Kebijakan Privasi (#/tentang)
 * Dapat diakses seluruh peran (Owner, Admin, Kasir) dari Sidebar, Menu Lainnya, maupun Menu Akun.
 */

import { ICONS } from '../utils/ui.js';
import { escapeHtml } from '../utils/format.js';
import { bukaTautanEksternal } from '../utils/native.js';
import {
  LEGAL_INFO,
  renderKontenPrivasiHtml,
  renderKontenSyaratHtml,
  renderKontenTentangHtml
} from '../utils/legal.js';

function bacaTabAwalDariHash() {
  try {
    const hash = String(window.location.hash || '');
    const qIdx = hash.indexOf('?');
    if (qIdx === -1) return 'tentang';
    const sp = new URLSearchParams(hash.slice(qIdx + 1));
    const t = String(sp.get('tab') || '').toLowerCase();
    if (t === 'syarat' || t === 'terms') return 'syarat';
    if (t === 'privasi' || t === 'privacy') return 'privasi';
  } catch (_) { }
  return 'tentang';
}

export function renderTentangModule(container) {
  let activeTab = bacaTabAwalDariHash();
  const webHref = `${LEGAL_INFO.websiteUrl.replace(/\/+$/, '')}/?view=web`;
  const waHref = `https://wa.me/${LEGAL_INFO.supportWa}?text=${encodeURIComponent(`Halo Tim ${LEGAL_INFO.appName}, saya membutuhkan bantuan.`)}`;

  const renderTabBody = (tab) => {
    if (tab === 'syarat') return renderKontenSyaratHtml();
    if (tab === 'privasi') return renderKontenPrivasiHtml();
    return renderKontenTentangHtml();
  };

  container.innerHTML = `
    <div class="stack" style="gap: var(--sp-4);">
      <div class="page-header">
        <div>
          <h2>Tentang Aplikasi &amp; Kebijakan Legal</h2>
          <p>${escapeHtml(LEGAL_INFO.appName)} • ${escapeHtml(LEGAL_INFO.companyName)} (${escapeHtml(LEGAL_INFO.websiteDomain)})</p>
        </div>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          <a href="${escapeHtml(webHref)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm" data-ext-url="${escapeHtml(webHref)}" style="text-decoration: none;">
            ${ICONS.arrowUpRight}
            <span>Website Resmi</span>
          </a>
          <a href="${waHref}" target="_blank" rel="noopener" class="btn btn-primary btn-sm" data-ext-url="${escapeHtml(waHref)}" style="text-decoration: none;">
            ${ICONS.messageCircle}
            <span>Support WhatsApp</span>
          </a>
        </div>
      </div>

      <div class="segmented" id="tabs-tentang" role="tablist">
        <button type="button" class="btn btn-sm ${activeTab === 'tentang' ? 'active' : ''}" data-tentang-tab="tentang" role="tab" aria-pressed="${activeTab === 'tentang'}">
          ${ICONS.info}
          <span>Tentang Aplikasi</span>
        </button>
        <button type="button" class="btn btn-sm ${activeTab === 'syarat' ? 'active' : ''}" data-tentang-tab="syarat" role="tab" aria-pressed="${activeTab === 'syarat'}">
          ${ICONS.clipboard}
          <span>Syarat &amp; Ketentuan</span>
        </button>
        <button type="button" class="btn btn-sm ${activeTab === 'privasi' ? 'active' : ''}" data-tentang-tab="privasi" role="tab" aria-pressed="${activeTab === 'privasi'}">
          ${ICONS.lock}
          <span>Kebijakan Privasi</span>
        </button>
      </div>

      <div id="tentang-tab-body">${renderTabBody(activeTab)}</div>
    </div>
  `;

  const bindExternalLinks = (rootEl) => {
    (rootEl || container).querySelectorAll('[data-ext-url]').forEach((el) => {
      if (el.dataset.extBound === '1') return;
      el.dataset.extBound = '1';
      el.addEventListener('click', (e) => {
        const targetUrl = el.getAttribute('data-ext-url');
        if (!targetUrl) return;
        e.preventDefault();
        bukaTautanEksternal(targetUrl);
      });
    });
  };

  bindExternalLinks(container);

  const bodyEl = container.querySelector('#tentang-tab-body');
  const setTab = (next) => {
    activeTab = next;
    container.querySelectorAll('[data-tentang-tab]').forEach((b) => {
      const isAct = b.getAttribute('data-tentang-tab') === next;
      b.classList.toggle('active', isAct);
      b.setAttribute('aria-pressed', String(isAct));
    });
    if (bodyEl) {
      bodyEl.innerHTML = renderTabBody(next);
      bindExternalLinks(bodyEl);
    }
  };

  container.querySelectorAll('[data-tentang-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-tentang-tab') || 'tentang';
      setTab(next);
    });
  });
}
