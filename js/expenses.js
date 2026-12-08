import { addExpense, deleteExpense } from './api.js';
import { formatRupiah } from './config.js';

let initialized = false;
let searchQuery = '';
let selectedCat = 'Semua';

const getExpenses = () => (window.APP_DATA && Array.isArray(window.APP_DATA.pengeluaran) ? window.APP_DATA.pengeluaran : []);
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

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
  if (document.getElementById('expenses-style')) return;
  const s = document.createElement('style');
  s.id = 'expenses-style';
  s.textContent = `
    .exp-layout{display:grid;grid-template-columns:340px 1fr;gap:14px;align-items:start}
    .exp-panel{padding:16px}
    .exp-title{font-size:1rem;font-weight:700;margin-bottom:12px}
    .exp-toolbar{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px;align-items:center}
    .exp-toolbar .glass-input{flex:1;min-width:150px}
    .exp-summary{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;margin-bottom:12px;border-radius:var(--radius-sm);background:var(--input-bg);border:1px solid var(--glass-border)}
    .exp-list{display:flex;flex-direction:column;gap:8px}
    .exp-item{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 14px;border-radius:var(--radius-md);background:var(--input-bg);border:1px solid var(--glass-border)}
    .exp-item-info{min-width:0;flex:1}
    .exp-item-cat{display:inline-block;font-size:.72rem;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--accent-soft);color:var(--text-primary);margin-right:6px}
    .exp-item-date{font-size:.75rem;color:var(--text-secondary)}
    .exp-item-desc{font-size:.9rem;font-weight:600;margin-top:4px;word-break:break-word}
    .exp-item-right{display:flex;align-items:center;gap:10px;flex-shrink:0}
    .exp-amount{font-weight:700;color:var(--danger);white-space:nowrap}
    @media(max-width:900px){.exp-layout{grid-template-columns:1fr}}
  `;
  document.head.appendChild(s);
}

function buildMarkup(root) {
  root.innerHTML = `
    <div class="exp-layout">
      <section class="glass-card exp-panel">
        <h2 class="exp-title">Catat Pengeluaran</h2>
        <form id="exp-form">
          <div class="form-group">
            <label for="exp-date">Tanggal</label>
            <input id="exp-date" type="date" class="glass-input" value="${todayStr()}" required>
          </div>
          <div class="form-group">
            <label for="exp-cat">Kategori</label>
            <input id="exp-cat" list="exp-cat-list" class="glass-input" placeholder="Operasional / Bahan Baku" value="Operasional" required>
            <datalist id="exp-cat-list">
              <option value="Operasional"></option>
              <option value="Bahan Baku"></option>
              <option value="Gaji Karyawan"></option>
              <option value="Listrik & Air"></option>
              <option value="Sewa Tempat"></option>
              <option value="Lainnya"></option>
            </datalist>
          </div>
          <div class="form-group">
            <label for="exp-desc">Keterangan</label>
            <input id="exp-desc" class="glass-input" placeholder="Contoh: Beli kemasan cup" required>
          </div>
          <div class="form-group">
            <label for="exp-amount">Nominal (Rp)</label>
            <input id="exp-amount" type="number" min="1" class="glass-input" placeholder="50000" required>
          </div>
          <button type="submit" id="exp-submit" class="btn btn-primary" style="width:100%">Simpan Pengeluaran</button>
        </form>
      </section>

      <section class="glass-card exp-panel">
        <div class="exp-toolbar">
          <input id="exp-search" type="search" class="glass-input" placeholder="Cari keterangan atau kategori...">
          <select id="exp-cat-filter" class="glass-input" style="max-width:170px"></select>
        </div>
        <div class="exp-summary">
          <span style="font-size:.85rem;color:var(--text-secondary)">Total Pengeluaran (Filter)</span>
          <strong id="exp-total" style="color:var(--danger);font-size:1.05rem">Rp 0</strong>
        </div>
        <div id="exp-list" class="exp-list"></div>
      </section>
    </div>`;
}

export function renderExpenses() {
  const listEl = document.getElementById('exp-list');
  const catEl = document.getElementById('exp-cat-filter');
  const totalEl = document.getElementById('exp-total');
  if (!listEl || !catEl || !totalEl) return;

  const expenses = getExpenses();
  const cats = ['Semua', ...new Set(expenses.map(e => e.kategori || 'Operasional').filter(Boolean))];
  catEl.innerHTML = cats.map(c => `<option value="${esc(c)}" ${c === selectedCat ? 'selected' : ''}>${esc(c)}</option>`).join('');

  const q = searchQuery.toLowerCase();
  const filtered = expenses
    .filter(e => {
      const matchCat = selectedCat === 'Semua' || (e.kategori || 'Operasional') === selectedCat;
      const matchQ = !q || `${e.keterangan} ${e.kategori} ${e.tanggal}`.toLowerCase().includes(q);
      return matchCat && matchQ;
    })
    .sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.created_at || '').localeCompare(String(a.created_at || '')));

  const total = filtered.reduce((sum, e) => sum + (Number(e.nominal) || 0), 0);
  totalEl.textContent = formatRupiah(total);

  if (!filtered.length) {
    listEl.innerHTML = `<div class="placeholder-panel"><p>Belum ada data pengeluaran.</p></div>`;
    return;
  }

  listEl.innerHTML = filtered.map(e => `
    <article class="exp-item">
      <div class="exp-item-info">
        <div>
          <span class="exp-item-cat">${esc(e.kategori || 'Operasional')}</span>
          <span class="exp-item-date">${esc(String(e.tanggal || '').slice(0, 10))}</span>
        </div>
        <div class="exp-item-desc">${esc(e.keterangan || '-')}</div>
      </div>
      <div class="exp-item-right">
        <span class="exp-amount">-${formatRupiah(e.nominal)}</span>
        <button type="button" class="btn btn-ghost btn-icon" style="color:var(--danger)" data-del="${esc(e.id)}" title="Hapus" aria-label="Hapus pengeluaran">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
        </button>
      </div>
    </article>`).join('');
}

async function handleSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('exp-submit');
  const payload = {
    tanggal: document.getElementById('exp-date').value || todayStr(),
    kategori: document.getElementById('exp-cat').value.trim() || 'Operasional',
    keterangan: document.getElementById('exp-desc').value.trim(),
    nominal: Number(document.getElementById('exp-amount').value) || 0
  };
  if (payload.nominal <= 0) {
    toast('Nominal harus lebih dari 0', 'err');
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Menyimpan...';
  try {
    const saved = await addExpense(payload);
    if (!window.APP_DATA) window.APP_DATA = {};
    if (!Array.isArray(window.APP_DATA.pengeluaran)) window.APP_DATA.pengeluaran = [];
    window.APP_DATA.pengeluaran.push(saved);

    document.getElementById('exp-desc').value = '';
    document.getElementById('exp-amount').value = '';
    renderExpenses();
    window.dispatchEvent(new CustomEvent('expenses-updated'));
    toast('Pengeluaran berhasil dicatat');
  } catch (err) {
    toast(err.message, 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Pengeluaran';
  }
}

async function handleDelete(id) {
  const item = getExpenses().find(e => String(e.id) === String(id));
  if (!item || !confirm(`Hapus pengeluaran "${item.keterangan}" (${formatRupiah(item.nominal)})?`)) return;
  try {
    await deleteExpense(id);
    window.APP_DATA.pengeluaran = getExpenses().filter(e => String(e.id) !== String(id));
    renderExpenses();
    window.dispatchEvent(new CustomEvent('expenses-updated'));
    toast('Pengeluaran dihapus');
  } catch (err) {
    toast(err.message, 'err');
  }
}

export function initExpenses() {
  const root = document.getElementById('view-expenses');
  if (!root) return;
  if (!initialized) {
    initialized = true;
    injectStyles();
    buildMarkup(root);

    document.getElementById('exp-form').addEventListener('submit', handleSubmit);
    document.getElementById('exp-search').addEventListener('input', e => {
      searchQuery = e.target.value;
      renderExpenses();
    });
    document.getElementById('exp-cat-filter').addEventListener('change', e => {
      selectedCat = e.target.value;
      renderExpenses();
    });
    document.getElementById('exp-list').addEventListener('click', e => {
      const btn = e.target.closest('button[data-del]');
      if (btn) handleDelete(btn.dataset.del);
    });
    window.addEventListener('app-data-ready', renderExpenses);
    window.addEventListener('expenses-updated', renderExpenses);
  }
  renderExpenses();
}
