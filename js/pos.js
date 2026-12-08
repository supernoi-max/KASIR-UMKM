import { saveTransaction } from './api.js';
import { formatRupiah } from './config.js';

let initialized = false, cart = [], searchQuery = '', selectedCat = 'Semua';
let diskonPersen = 0, pajakPersen = 0, defaultsLoaded = false, lastReceipt = null;

const isProductVisible = p => {
  const status = String(p?.status ?? '').trim().toLowerCase();
  return status !== 'nonaktif' && status !== 'deleted';
};
const getProducts = () => (window.APP_DATA && Array.isArray(window.APP_DATA.produk) ? window.APP_DATA.produk.filter(isProductVisible) : []);
const getSettings = () => (window.APP_DATA && window.APP_DATA.pengaturan ? window.APP_DATA.pengaturan : {});
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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

function injectStyles() {
  if (document.getElementById('pos-style')) return;
  const s = document.createElement('style');
  s.id = 'pos-style';
  s.textContent = `.pos-layout{display:grid;grid-template-columns:1fr 350px;gap:14px;align-items:start}@media(max-width:960px){.pos-layout{grid-template-columns:1fr}}.pos-toolbar{display:flex;gap:8px;padding:12px;margin-bottom:12px}.pos-toolbar .glass-input{flex:1}.pos-cats{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}.pos-cat-btn{padding:6px 12px;border-radius:999px;font-size:.78rem;font-weight:600;background:var(--input-bg);border:1px solid var(--glass-border)}.pos-cat-btn.active{background:var(--accent);color:#fff;border-color:var(--accent)}.pos-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.pos-item{padding:12px;text-align:left;display:flex;flex-direction:column;gap:5px;transition:transform .12s;cursor:pointer;width:100%}.pos-item:active{transform:scale(.97)}.pos-item.out{opacity:.55;cursor:not-allowed}.pos-item-name{font-weight:700;font-size:.88rem;line-height:1.25}.pos-item-price{font-weight:700;color:var(--accent);font-size:.9rem}.pos-item-stok{font-size:.72rem;color:var(--text-secondary)}.pos-cart{padding:16px;display:flex;flex-direction:column;gap:12px;position:sticky;top:16px}.pos-cart-list{display:flex;flex-direction:column;gap:8px;max-height:250px;overflow-y:auto}.pos-cart-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px;border-radius:var(--radius-sm);background:var(--input-bg)}.pos-qty{display:inline-flex;align-items:center;gap:6px}.pos-qty button{width:26px;height:26px;border-radius:8px;background:var(--surface-hover);font-weight:700}.pos-summary{display:flex;flex-direction:column;gap:6px;padding-top:10px;border-top:1px solid var(--glass-border);font-size:.85rem}.pos-sum-row{display:flex;justify-content:space-between;align-items:center;gap:8px}.pos-sum-total{font-size:1.1rem;font-weight:800;color:var(--accent);padding-top:4px}.pos-quick-cash{display:flex;flex-wrap:wrap;gap:6px}.pos-quick-cash button{font-size:.74rem;padding:4px 8px;border-radius:8px;background:var(--input-bg);border:1px solid var(--glass-border)}.receipt-preview{font-family:monospace;font-size:12px;background:#fff;color:#000;padding:14px;border-radius:10px;max-height:58dvh;overflow-y:auto}.receipt-center{text-align:center}.receipt-line{border-top:1px dashed #444;margin:8px 0}.receipt-row{display:flex;justify-content:space-between;gap:8px}#pos-thermal-print{display:none}@media print{@page{size:58mm auto;margin:0}body{background:#fff !important;margin:0 !important;padding:0 !important}#app-shell,.modal-backdrop,.toast-container,.lock-screen{display:none !important}#pos-thermal-print{display:block !important;width:58mm;padding:2.5mm;font-family:monospace;font-size:11px;line-height:1.35;color:#000;background:#fff}}`;
  document.head.appendChild(s);
}

function buildMarkup(root) {
  root.innerHTML = `<div class="pos-layout"><div><div class="glass-card pos-toolbar"><input id="pos-search" type="search" class="glass-input" placeholder="Cari produk atau SKU..."></div><div id="pos-cats" class="pos-cats"></div><div id="pos-grid" class="pos-grid"></div></div><aside class="glass-card pos-cart"><div class="pos-sum-row"><strong>Keranjang</strong><button type="button" id="pos-clear-cart" class="btn btn-ghost" style="padding:4px 10px;font-size:.75rem">Kosongkan</button></div><div id="pos-cart-list" class="pos-cart-list"></div><div class="pos-summary"><div class="pos-sum-row"><span>Subtotal</span><strong id="pos-subtotal">Rp0</strong></div><div class="pos-sum-row"><span>Diskon (%)</span><input id="pos-diskon" type="number" min="0" max="100" class="glass-input" style="width:74px;padding:4px 8px;text-align:right"></div><div class="pos-sum-row"><span>Pajak (%)</span><input id="pos-pajak" type="number" min="0" max="100" class="glass-input" style="width:74px;padding:4px 8px;text-align:right"></div><div class="pos-sum-row pos-sum-total"><span>Total Bayar</span><span id="pos-total">Rp0</span></div><div class="pos-sum-row"><span>Metode</span><select id="pos-metode" class="glass-input" style="width:120px;padding:5px 8px"><option value="Tunai">Tunai</option><option value="QRIS">QRIS</option><option value="Transfer">Transfer</option></select></div><div class="pos-sum-row"><span>Uang Diterima</span><input id="pos-paid" type="number" min="0" class="glass-input" style="width:120px;padding:5px 8px;text-align:right"></div><div id="pos-quick-cash" class="pos-quick-cash"></div><div class="pos-sum-row"><span>Kembalian</span><strong id="pos-change">Rp0</strong></div></div><button type="button" id="pos-checkout" class="btn btn-primary" style="width:100%">Bayar &amp; Cetak Struk</button></aside></div><div id="pos-receipt-modal" class="modal-backdrop hidden" role="dialog" aria-modal="true"><div class="modal-box glass-card" style="max-width:380px"><div class="modal-header"><h2>Transaksi Berhasil</h2></div><div id="pos-receipt-body" class="receipt-preview"></div><div class="modal-actions" style="flex-wrap:wrap"><button type="button" id="pos-print-btn" class="btn btn-ghost">Cetak Struk</button><button type="button" id="pos-wa-btn" class="btn btn-primary">Kirim WhatsApp</button><button type="button" id="pos-close-receipt" class="btn btn-ghost">Tutup</button></div></div></div>`;
  if (!document.getElementById('pos-thermal-print')) {
    const p = document.createElement('div');
    p.id = 'pos-thermal-print';
    document.body.appendChild(p);
  }
}

function calcTotals() {
  const subtotal = cart.reduce((s, i) => s + i.harga_jual * i.qty, 0);
  const dPct = Math.min(100, Math.max(0, Number(diskonPersen) || 0));
  const pPct = Math.min(100, Math.max(0, Number(pajakPersen) || 0));
  const diskonNominal = Math.round(subtotal * (dPct / 100));
  const afterDisc = Math.max(0, subtotal - diskonNominal);
  const pajakNominal = Math.round(afterDisc * (pPct / 100));
  const totalBayar = afterDisc + pajakNominal;
  const uangDiterima = Number(document.getElementById('pos-paid')?.value) || 0;
  return { subtotal, dPct, diskonNominal, pPct, pajakNominal, totalBayar, uangDiterima, kembalian: Math.max(0, uangDiterima - totalBayar) };
}

function updateSummary() {
  const t = calcTotals();
  document.getElementById('pos-subtotal').textContent = formatRupiah(t.subtotal);
  document.getElementById('pos-total').textContent = formatRupiah(t.totalBayar);
  document.getElementById('pos-change').textContent = formatRupiah(t.kembalian);
  const qc = document.getElementById('pos-quick-cash');
  if (qc) {
    const opts = [t.totalBayar, 10000, 20000, 50000, 100000].filter((v, idx, a) => v > 0 && a.indexOf(v) === idx);
    qc.innerHTML = opts.map((v, i) => `<button type="button" data-cash="${v}">${i === 0 ? 'Uang Pas' : formatRupiah(v)}</button>`).join('');
  }
}

function addToCart(id) {
  const prod = getProducts().find(p => String(p.id) === String(id));
  if (!prod) return toast('Produk tidak ditemukan', 'err');
  const stok = Number(prod.stok) || 0;
  const existing = cart.find(c => String(c.id) === String(id));
  const nextQty = (existing ? existing.qty : 0) + 1;
  if (stok <= 0 || nextQty > stok) return toast(`Stok "${prod.nama}" tidak mencukupi (sisa: ${stok})`, 'err');
  if (existing) existing.qty = nextQty;
  else cart.push({ id: prod.id, nama: prod.nama, harga_jual: Number(prod.harga_jual) || 0, harga_modal: Number(prod.harga_modal) || 0, satuan: prod.satuan || 'pcs', qty: 1 });
  renderCart();
}

function changeQty(id, delta) {
  const idx = cart.findIndex(c => String(c.id) === String(id));
  if (idx < 0) return;
  const nextQty = cart[idx].qty + delta;
  if (nextQty <= 0) cart.splice(idx, 1);
  else {
    const stok = Number(getProducts().find(p => String(p.id) === String(id))?.stok) || 0;
    if (nextQty > stok) return toast(`Stok maksimal: ${stok}`, 'err');
    cart[idx].qty = nextQty;
  }
  renderCart();
}

function renderCart() {
  const el = document.getElementById('pos-cart-list');
  if (!el) return;
  el.innerHTML = cart.length ? cart.map(c => `<div class="pos-cart-row"><div style="min-width:0;flex:1"><div style="font-weight:600;font-size:.83rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.nama)}</div><div style="font-size:.75rem;color:var(--text-secondary)">${formatRupiah(c.harga_jual)} x ${c.qty}</div></div><div class="pos-qty"><button type="button" data-q="-1" data-id="${esc(c.id)}">-</button><span style="min-width:18px;text-align:center;font-weight:700">${c.qty}</span><button type="button" data-q="1" data-id="${esc(c.id)}">+</button></div></div>`).join('') : `<p style="font-size:.82rem;color:var(--text-secondary);text-align:center;padding:14px 0">Keranjang masih kosong</p>`;
  updateSummary();
}

function buildReceiptHtml(trx, items) {
  const s = getSettings();
  const rows = items.map(i => `<div class="receipt-row"><span>${esc(i.nama)} x${i.qty}</span><span>${formatRupiah(i.harga_jual * i.qty)}</span></div>`).join('');
  return `<div class="receipt-center"><strong>${esc(s.nama_toko || 'UMKM Store')}</strong><br>${esc(s.alamat_toko || '')}${s.struk_header ? `<br>${esc(s.struk_header)}` : ''}</div><div class="receipt-line"></div><div class="receipt-row"><span>No: ${esc(trx.id)}</span><span>${esc(trx.metode_bayar)}</span></div><div>${esc(new Date(trx.tanggal).toLocaleString('id-ID'))}</div><div class="receipt-line"></div>${rows}<div class="receipt-line"></div><div class="receipt-row"><span>Subtotal</span><span>${formatRupiah(trx.subtotal)}</span></div>${trx.diskon_nominal > 0 ? `<div class="receipt-row"><span>Diskon (${trx.diskon_persen}%)</span><span>-${formatRupiah(trx.diskon_nominal)}</span></div>` : ''}${trx.pajak_nominal > 0 ? `<div class="receipt-row"><span>Pajak (${trx.pajak_persen}%)</span><span>${formatRupiah(trx.pajak_nominal)}</span></div>` : ''}<div class="receipt-row"><strong>TOTAL</strong><strong>${formatRupiah(trx.total_bayar)}</strong></div><div class="receipt-row"><span>Bayar</span><span>${formatRupiah(trx.uang_diterima)}</span></div><div class="receipt-row"><span>Kembali</span><span>${formatRupiah(trx.kembalian)}</span></div><div class="receipt-line"></div><div class="receipt-center">${esc(s.struk_footer || 'Terima kasih!')}</div>`;
}

function openWhatsApp() {
  if (!lastReceipt) return;
  const { trx, items } = lastReceipt;
  const s = getSettings();
  const lines = [
    `*${s.nama_toko || 'UMKM Store'}*`, s.alamat_toko || '',
    `No: ${trx.id}`, `Tgl: ${new Date(trx.tanggal).toLocaleString('id-ID')}`,
    '--------------------',
    ...items.map(i => `${i.nama} (${i.qty}x) = ${formatRupiah(i.harga_jual * i.qty)}`),
    '--------------------',
    `Subtotal: ${formatRupiah(trx.subtotal)}`,
    ...(trx.diskon_nominal > 0 ? [`Diskon (${trx.diskon_persen}%): -${formatRupiah(trx.diskon_nominal)}`] : []),
    ...(trx.pajak_nominal > 0 ? [`Pajak (${trx.pajak_persen}%): ${formatRupiah(trx.pajak_nominal)}`] : []),
    `*TOTAL: ${formatRupiah(trx.total_bayar)}*`,
    `Bayar (${trx.metode_bayar}): ${formatRupiah(trx.uang_diterima)}`,
    `Kembali: ${formatRupiah(trx.kembalian)}`, '',
    s.struk_footer || 'Terima kasih telah berbelanja!'
  ].filter(Boolean).join('\n');
  window.open(`https://wa.me/?text=${encodeURIComponent(lines)}`, '_blank', 'noopener');
}

async function handleCheckout() {
  if (!cart.length) return toast('Keranjang masih kosong', 'err');
  const products = getProducts();
  for (const item of cart) {
    const prod = products.find(p => String(p.id) === String(item.id));
    const stok = Number(prod?.stok) || 0;
    if (!prod || stok < item.qty) return toast(`Stok "${item.nama}" tidak cukup (tersisa ${stok})`, 'err');
  }
  const t = calcTotals();
  const metode = document.getElementById('pos-metode').value;
  if (metode === 'Tunai' && t.uangDiterima < t.totalBayar) return toast('Uang diterima kurang dari total bayar', 'err');

  const btn = document.getElementById('pos-checkout');
  btn.disabled = true;
  btn.textContent = 'Memproses...';
  try {
    const itemsCopy = cart.map(c => ({ ...c }));
    const saved = await saveTransaction({
      items: itemsCopy, subtotal: t.subtotal, diskon_persen: t.dPct, diskon_nominal: t.diskonNominal,
      pajak_persen: t.pPct, pajak_nominal: t.pajakNominal, total_bayar: t.totalBayar,
      uang_diterima: t.uangDiterima || t.totalBayar, kembalian: t.kembalian, metode_bayar: metode
    });
    itemsCopy.forEach(item => {
      const p = products.find(pr => String(pr.id) === String(item.id));
      if (p) p.stok = Math.max(0, (Number(p.stok) || 0) - item.qty);
    });
    if (!Array.isArray(window.APP_DATA.transaksi)) window.APP_DATA.transaksi = [];
    window.APP_DATA.transaksi.push(saved);

    lastReceipt = { trx: saved, items: itemsCopy };
    const html = buildReceiptHtml(saved, itemsCopy);
    document.getElementById('pos-receipt-body').innerHTML = html;
    document.getElementById('pos-thermal-print').innerHTML = html;
    document.getElementById('pos-receipt-modal').classList.remove('hidden');

    cart = [];
    document.getElementById('pos-paid').value = '';
    renderPos();
    window.dispatchEvent(new CustomEvent('products-updated'));
    toast('Transaksi berhasil disimpan');
  } catch (err) {
    toast(err.message, 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Bayar & Cetak Struk';
  }
}

export function renderPos() {
  const s = getSettings();
  if (!defaultsLoaded && window.APP_DATA) {
    defaultsLoaded = true;
    diskonPersen = Number(s.default_diskon) || 0;
    pajakPersen = Number(s.default_pajak) || 0;
    const dEl = document.getElementById('pos-diskon'), pEl = document.getElementById('pos-pajak');
    if (dEl) dEl.value = diskonPersen;
    if (pEl) pEl.value = pajakPersen;
  }
  const gridEl = document.getElementById('pos-grid'), catsEl = document.getElementById('pos-cats');
  if (!gridEl || !catsEl) return;

  const products = getProducts();
  const cats = ['Semua', ...new Set(products.map(p => p.kategori || 'Umum').filter(Boolean))];
  catsEl.innerHTML = cats.map(c => `<button type="button" class="pos-cat-btn ${c === selectedCat ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');

  const q = String(searchQuery || '').trim().toLowerCase();
  const filtered = products.filter(p => (selectedCat === 'Semua' || (p.kategori || 'Umum') === selectedCat) && (!q || `${p.nama ?? ''} ${p.sku ?? ''} ${p.kategori ?? ''}`.toLowerCase().includes(q)));
  gridEl.innerHTML = filtered.length ? filtered.map(p => {
    const stok = Number(p.stok) || 0;
    return `<button type="button" class="glass-card pos-item ${stok <= 0 ? 'out' : ''}" data-id="${esc(p.id)}" ${stok <= 0 ? 'disabled' : ''}><div class="pos-item-name">${esc(p.nama)}</div><div class="pos-item-price">${formatRupiah(p.harga_jual)}</div><div class="pos-item-stok">${stok <= 0 ? 'Habis' : `Stok: ${stok} ${esc(p.satuan || 'pcs')}`}</div></button>`;
  }).join('') : `<div class="glass-card placeholder-panel" style="grid-column:1/-1"><p>Produk tidak ditemukan.</p></div>`;
  renderCart();
}

export function initPos() {
  const root = document.getElementById('view-pos');
  if (!root) return;
  if (!initialized) {
    initialized = true;
    injectStyles();
    buildMarkup(root);
    document.getElementById('pos-search').addEventListener('input', e => { searchQuery = e.target.value; renderPos(); });
    document.getElementById('pos-cats').addEventListener('click', e => { const b = e.target.closest('button[data-cat]'); if (b) { selectedCat = b.dataset.cat; renderPos(); } });
    document.getElementById('pos-grid').addEventListener('click', e => { const c = e.target.closest('.pos-item[data-id]'); if (c) addToCart(c.dataset.id); });
    document.getElementById('pos-cart-list').addEventListener('click', e => { const b = e.target.closest('button[data-q]'); if (b) changeQty(b.dataset.id, Number(b.dataset.q)); });
    document.getElementById('pos-clear-cart').addEventListener('click', () => { cart = []; renderCart(); });
    document.getElementById('pos-diskon').addEventListener('input', e => { diskonPersen = e.target.value; updateSummary(); });
    document.getElementById('pos-pajak').addEventListener('input', e => { pajakPersen = e.target.value; updateSummary(); });
    document.getElementById('pos-paid').addEventListener('input', updateSummary);
    document.getElementById('pos-metode').addEventListener('change', e => { if (e.target.value !== 'Tunai') document.getElementById('pos-paid').value = calcTotals().totalBayar; updateSummary(); });
    document.getElementById('pos-quick-cash').addEventListener('click', e => { const b = e.target.closest('button[data-cash]'); if (b) { document.getElementById('pos-paid').value = b.dataset.cash; updateSummary(); } });
    document.getElementById('pos-checkout').addEventListener('click', handleCheckout);
    document.getElementById('pos-print-btn').addEventListener('click', () => window.print());
    document.getElementById('pos-wa-btn').addEventListener('click', openWhatsApp);
    document.getElementById('pos-close-receipt').addEventListener('click', () => document.getElementById('pos-receipt-modal').classList.add('hidden'));
    window.addEventListener('products-updated', renderPos);
    window.addEventListener('app-data-ready', renderPos);
  }
  renderPos();
}
