import { upsertProduct, deleteProduct } from './api.js';
import { formatRupiah } from './config.js';

let initialized = false;
let searchQuery = '';
let selectedCat = 'Semua';

const isProductVisible = p => {
  const status = String(p?.status ?? '').trim().toLowerCase();
  return status !== 'nonaktif' && status !== 'deleted';
};
const getProducts = () => (window.APP_DATA && Array.isArray(window.APP_DATA.produk) ? window.APP_DATA.produk.filter(isProductVisible) : []);

function toast(msg, type = 'ok') {
  const box = document.getElementById('toast-container');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast glass-card';
  el.style.borderLeft = `4px solid var(--${type === 'err' ? 'danger' : 'success'})`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function injectStyles() {
  if (document.getElementById('products-style')) return;
  const s = document.createElement('style');
  s.id = 'products-style';
  s.textContent = `
    .prd-toolbar{display:flex;flex-wrap:wrap;gap:10px;padding:14px;margin-bottom:12px;align-items:center}
    .prd-toolbar .glass-input{flex:1;min-width:180px}
    .prd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
    .prd-card{padding:14px;display:flex;flex-direction:column;gap:8px}
    .prd-head{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
    .prd-name{font-weight:700;font-size:.98rem;line-height:1.3}
    .prd-meta{font-size:.75rem;color:var(--text-secondary)}
    .prd-badge{font-size:.72rem;font-weight:700;padding:3px 8px;border-radius:999px;white-space:nowrap}
    .prd-badge.low{background:rgba(239,68,68,.18);color:#dc2626;border:1px solid rgba(239,68,68,.4)}
    .prd-badge.ok{background:rgba(16,185,129,.16);color:#059669;border:1px solid rgba(16,185,129,.35)}
    .prd-prices{display:flex;justify-content:space-between;font-size:.82rem;padding:8px 0;border-top:1px solid var(--glass-border);border-bottom:1px solid var(--glass-border)}
    .prd-actions{display:flex;gap:8px;justify-content:flex-end}
    .prd-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    @media(max-width:480px){.prd-form-grid{grid-template-columns:1fr}}
  `;
  document.head.appendChild(s);
}

function buildMarkup(root) {
  root.innerHTML = `
    <div class="glass-card prd-toolbar">
      <input id="prd-search" type="search" class="glass-input" placeholder="Cari nama atau SKU produk...">
      <select id="prd-cat-filter" class="glass-input" style="max-width:180px"></select>
      <button type="button" id="prd-add-btn" class="btn btn-primary">+ Tambah Produk</button>
    </div>
    <div id="prd-list" class="prd-grid"></div>
    <div id="prd-modal" class="modal-backdrop hidden" role="dialog" aria-modal="true">
      <div class="modal-box glass-card" style="max-width:500px;max-height:90dvh;overflow-y:auto">
        <div class="modal-header"><h2 id="prd-modal-title">Tambah Produk</h2></div>
        <form id="prd-form">
          <input type="hidden" id="prd-id">
          <div class="prd-form-grid">
            <div class="form-group"><label for="prd-sku">SKU / Kode</label><input id="prd-sku" class="glass-input" placeholder="PRD-001"></div>
            <div class="form-group"><label for="prd-kategori">Kategori</label><input id="prd-kategori" class="glass-input" placeholder="Makanan / Minuman" required></div>
          </div>
          <div class="form-group"><label for="prd-nama">Nama Produk *</label><input id="prd-nama" class="glass-input" required></div>
          <div class="prd-form-grid">
            <div class="form-group"><label for="prd-modal-price">Harga Modal (Rp)</label><input id="prd-modal-price" type="number" min="0" class="glass-input" required></div>
            <div class="form-group"><label for="prd-jual">Harga Jual (Rp)</label><input id="prd-jual" type="number" min="0" class="glass-input" required></div>
          </div>
          <div class="prd-form-grid">
            <div class="form-group"><label for="prd-stok">Stok</label><input id="prd-stok" type="number" min="0" class="glass-input" required></div>
            <div class="form-group"><label for="prd-satuan">Satuan</label><input id="prd-satuan" class="glass-input" value="pcs" required></div>
          </div>
          <div class="modal-actions">
            <button type="button" id="prd-cancel" class="btn btn-ghost">Batal</button>
            <button type="submit" id="prd-save" class="btn btn-primary">Simpan</button>
          </div>
        </form>
      </div>
    </div>`;
}

function openModal(product = null) {
  const modal = document.getElementById('prd-modal');
  document.getElementById('prd-modal-title').textContent = product ? 'Edit Produk' : 'Tambah Produk';
  document.getElementById('prd-id').value = product ? product.id : '';
  document.getElementById('prd-sku').value = product ? product.sku || '' : '';
  document.getElementById('prd-kategori').value = product ? product.kategori || 'Umum' : 'Umum';
  document.getElementById('prd-nama').value = product ? product.nama || '' : '';
  document.getElementById('prd-modal-price').value = product ? Number(product.harga_modal) || 0 : 0;
  document.getElementById('prd-jual').value = product ? Number(product.harga_jual) || 0 : 0;
  document.getElementById('prd-stok').value = product ? Number(product.stok) || 0 : 0;
  document.getElementById('prd-satuan').value = product ? product.satuan || 'pcs' : 'pcs';
  modal.classList.remove('hidden');
}

function closeModal() {
  document.getElementById('prd-modal')?.classList.add('hidden');
}

export function renderProducts() {
  const listEl = document.getElementById('prd-list');
  const catEl = document.getElementById('prd-cat-filter');
  if (!listEl || !catEl) return;

  const products = getProducts();
  const cats = ['Semua', ...new Set(products.map(p => p.kategori || 'Umum').filter(Boolean))];
  catEl.innerHTML = cats.map(c => `<option value="${esc(c)}" ${c === selectedCat ? 'selected' : ''}>${esc(c)}</option>`).join('');

  const q = String(searchQuery || '').trim().toLowerCase();
  const filtered = products.filter(p => {
    const matchCat = selectedCat === 'Semua' || (p.kategori || 'Umum') === selectedCat;
    const matchQ = !q || `${p.nama ?? ''} ${p.sku ?? ''} ${p.kategori ?? ''}`.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  if (!filtered.length) {
    listEl.innerHTML = `<div class="glass-card placeholder-panel" style="grid-column:1/-1"><p>Belum ada produk sesuai filter.</p></div>`;
    return;
  }

  listEl.innerHTML = filtered.map(p => {
    const stok = Number(p.stok) || 0;
    const isLow = stok <= 5;
    return `
      <article class="glass-card prd-card" data-id="${esc(p.id)}">
        <div class="prd-head">
          <div>
            <div class="prd-name">${esc(p.nama)}</div>
            <div class="prd-meta">${esc(p.sku || '-')} &bull; ${esc(p.kategori || 'Umum')}</div>
          </div>
          <span class="prd-badge ${isLow ? 'low' : 'ok'}">${isLow ? 'Stok Tipis: ' : 'Stok: '}${stok} ${esc(p.satuan || 'pcs')}</span>
        </div>
        <div class="prd-prices">
          <div><span class="prd-meta">Modal</span><br><strong>${formatRupiah(p.harga_modal)}</strong></div>
          <div style="text-align:right"><span class="prd-meta">Jual</span><br><strong style="color:var(--accent)">${formatRupiah(p.harga_jual)}</strong></div>
        </div>
        <div class="prd-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-act="edit" data-id="${esc(p.id)}">Edit</button>
          <button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger)" data-act="del" data-id="${esc(p.id)}">Hapus</button>
        </div>
      </article>`;
  }).join('');
}

async function handleSave(e) {
  e.preventDefault();
  const btn = document.getElementById('prd-save');
  const payload = {
    id: document.getElementById('prd-id').value || undefined,
    sku: document.getElementById('prd-sku').value.trim(),
    kategori: document.getElementById('prd-kategori').value.trim() || 'Umum',
    nama: document.getElementById('prd-nama').value.trim(),
    harga_modal: Number(document.getElementById('prd-modal-price').value) || 0,
    harga_jual: Number(document.getElementById('prd-jual').value) || 0,
    stok: Number(document.getElementById('prd-stok').value) || 0,
    satuan: document.getElementById('prd-satuan').value.trim() || 'pcs'
  };
  btn.disabled = true;
  btn.textContent = 'Menyimpan...';
  try {
    const saved = await upsertProduct(payload);
    if (!window.APP_DATA) window.APP_DATA = { produk: [] };
    if (!Array.isArray(window.APP_DATA.produk)) window.APP_DATA.produk = [];
    const idx = window.APP_DATA.produk.findIndex(p => String(p.id) === String(saved.id));
    if (idx >= 0) window.APP_DATA.produk[idx] = saved;
    else window.APP_DATA.produk.push(saved);

    closeModal();
    renderProducts();
    window.dispatchEvent(new CustomEvent('products-updated'));
    toast('Produk berhasil disimpan');
  } catch (err) {
    toast(err.message, 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan';
  }
}

async function handleDelete(id) {
  const item = getProducts().find(p => String(p.id) === String(id));
  if (!item || !confirm(`Hapus produk "${item.nama}"?`)) return;
  try {
    await deleteProduct(id);
    window.APP_DATA.produk = getProducts().filter(p => String(p.id) !== String(id));
    renderProducts();
    window.dispatchEvent(new CustomEvent('products-updated'));
    toast('Produk dihapus');
  } catch (err) {
    toast(err.message, 'err');
  }
}

export function initProducts() {
  const root = document.getElementById('view-products');
  if (!root) return;
  if (!initialized) {
    initialized = true;
    injectStyles();
    buildMarkup(root);

    document.getElementById('prd-search').addEventListener('input', e => {
      searchQuery = e.target.value;
      renderProducts();
    });
    document.getElementById('prd-cat-filter').addEventListener('change', e => {
      selectedCat = e.target.value;
      renderProducts();
    });
    document.getElementById('prd-add-btn').addEventListener('click', () => openModal(null));
    document.getElementById('prd-cancel').addEventListener('click', closeModal);
    document.getElementById('prd-form').addEventListener('submit', handleSave);
    document.getElementById('prd-list').addEventListener('click', e => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const id = btn.dataset.id;
      if (btn.dataset.act === 'edit') openModal(getProducts().find(p => String(p.id) === String(id)));
      if (btn.dataset.act === 'del') handleDelete(id);
    });
    window.addEventListener('products-updated', renderProducts);
    window.addEventListener('app-data-ready', renderProducts);
  }
  renderProducts();
}
