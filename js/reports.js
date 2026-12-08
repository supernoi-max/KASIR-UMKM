import { formatRupiah } from './config.js';

let initialized = false;
let period = 'month';
let chartType = 'bar';
let chartInstance = null;
let chartLoader = null;

const getTrx = () => (window.APP_DATA && Array.isArray(window.APP_DATA.transaksi) ? window.APP_DATA.transaksi : []);
const getExp = () => (window.APP_DATA && Array.isArray(window.APP_DATA.pengeluaran) ? window.APP_DATA.pengeluaran : []);

function toYmd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function normalizeDate(val) {
  if (!val) return '';
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s.slice(0, 10) : toYmd(d);
}

function getDateRange() {
  const now = new Date();
  const end = toYmd(now);
  if (period === 'today') return { start: end, end };
  if (period === '7d') {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    return { start: toYmd(d), end };
  }
  if (period === 'month') {
    const d = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start: toYmd(d), end };
  }
  const s = document.getElementById('rep-start')?.value || end;
  const e = document.getElementById('rep-end')?.value || end;
  return s <= e ? { start: s, end: e } : { start: e, end: s };
}

function loadChartJs() {
  if (window.Chart) return Promise.resolve(window.Chart);
  if (chartLoader) return chartLoader;
  chartLoader = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js';
    s.onload = () => resolve(window.Chart);
    s.onerror = () => reject(new Error('Gagal memuat Chart.js'));
    document.head.appendChild(s);
  });
  return chartLoader;
}

function injectStyles() {
  if (document.getElementById('reports-style')) return;
  const s = document.createElement('style');
  s.id = 'reports-style';
  s.textContent = `
    .rep-toolbar{display:flex;flex-wrap:wrap;gap:10px;padding:14px;margin-bottom:12px;align-items:center;justify-content:space-between}
    .rep-pills{display:flex;flex-wrap:wrap;gap:6px}
    .rep-pill{padding:7px 12px;border-radius:999px;font-size:.82rem;font-weight:600;background:var(--input-bg);border:1px solid var(--glass-border);color:var(--text-secondary)}
    .rep-pill.active{background:var(--accent);color:#fff;border-color:transparent;box-shadow:0 4px 12px var(--accent-soft)}
    .rep-custom{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .rep-custom .glass-input{width:auto;padding:7px 10px;font-size:.85rem}
    .rep-kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-bottom:12px}
    .rep-kpi{padding:16px;display:flex;flex-direction:column;gap:6px}
    .rep-kpi-label{font-size:.78rem;font-weight:600;color:var(--text-secondary);text-transform:uppercase;letter-spacing:.03em}
    .rep-kpi-val{font-size:1.22rem;font-weight:800;line-height:1.2}
    .rep-kpi-sub{font-size:.75rem;color:var(--text-muted)}
    .rep-kpi.highlight{border-color:var(--accent);box-shadow:0 8px 28px var(--accent-soft)}
    .rep-chart-card{padding:16px}
    .rep-chart-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap}
    .rep-chart-wrap{position:relative;height:300px;width:100%}
    @media(max-width:600px){.rep-chart-wrap{height:240px}}
  `;
  document.head.appendChild(s);
}

function buildMarkup(root) {
  const today = toYmd(new Date());
  root.innerHTML = `
    <div class="glass-card rep-toolbar">
      <div class="rep-pills" id="rep-periods">
        <button type="button" class="rep-pill" data-p="today">Hari Ini</button>
        <button type="button" class="rep-pill" data-p="7d">7 Hari</button>
        <button type="button" class="rep-pill active" data-p="month">Bulan Ini</button>
        <button type="button" class="rep-pill" data-p="custom">Custom</button>
      </div>
      <div class="rep-custom hidden" id="rep-custom-box">
        <input id="rep-start" type="date" class="glass-input" value="${today}">
        <span style="font-size:.8rem;color:var(--text-secondary)">s/d</span>
        <input id="rep-end" type="date" class="glass-input" value="${today}">
      </div>
    </div>

    <div class="rep-kpi-grid">
      <div class="glass-card rep-kpi">
        <span class="rep-kpi-label">Total Omzet</span>
        <span class="rep-kpi-val" id="kpi-omzet" style="color:var(--accent)">Rp 0</span>
        <span class="rep-kpi-sub" id="kpi-trx-count">0 transaksi</span>
      </div>
      <div class="glass-card rep-kpi">
        <span class="rep-kpi-label">Total HPP</span>
        <span class="rep-kpi-val" id="kpi-hpp">Rp 0</span>
        <span class="rep-kpi-sub">Harga Pokok Penjualan</span>
      </div>
      <div class="glass-card rep-kpi">
        <span class="rep-kpi-label">Laba Kotor</span>
        <span class="rep-kpi-val" id="kpi-kotor" style="color:var(--success)">Rp 0</span>
        <span class="rep-kpi-sub">Omzet - HPP</span>
      </div>
      <div class="glass-card rep-kpi">
        <span class="rep-kpi-label">Pengeluaran</span>
        <span class="rep-kpi-val" id="kpi-exp" style="color:var(--danger)">Rp 0</span>
        <span class="rep-kpi-sub" id="kpi-exp-count">0 catatan biaya</span>
      </div>
      <div class="glass-card rep-kpi highlight">
        <span class="rep-kpi-label">Laba Bersih</span>
        <span class="rep-kpi-val" id="kpi-bersih">Rp 0</span>
        <span class="rep-kpi-sub">Laba Kotor - Pengeluaran</span>
      </div>
    </div>

    <div class="glass-card rep-chart-card">
      <div class="rep-chart-head">
        <div>
          <h2 style="font-size:1rem;font-weight:700">Tren Omzet vs Pengeluaran</h2>
          <p id="rep-range-label" style="font-size:.78rem;color:var(--text-secondary)"></p>
        </div>
        <div class="rep-pills" id="rep-chart-types">
          <button type="button" class="rep-pill active" data-type="bar">Batang</button>
          <button type="button" class="rep-pill" data-type="line">Garis</button>
        </div>
      </div>
      <div class="rep-chart-wrap">
        <canvas id="rep-chart"></canvas>
      </div>
    </div>`;
}

async function renderChart(labels, omzetSeries, expSeries) {
  const canvas = document.getElementById('rep-chart');
  if (!canvas) return;
  try {
    const Chart = await loadChartJs();
    if (chartInstance) {
      chartInstance.destroy();
      chartInstance = null;
    }
    const isDark = document.body.classList.contains('theme-dark');
    const tickColor = isDark ? '#cbd5e1' : '#334155';
    const gridColor = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.08)';
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0ea5e9';

    chartInstance = new Chart(canvas, {
      type: chartType,
      data: {
        labels: labels.length ? labels : ['Tidak ada data'],
        datasets: [
          {
            label: 'Omzet',
            data: labels.length ? omzetSeries : [0],
            backgroundColor: chartType === 'bar' ? accent : 'rgba(14,165,233,0.18)',
            borderColor: accent,
            borderWidth: 2,
            borderRadius: 6,
            tension: 0.35,
            fill: chartType === 'line'
          },
          {
            label: 'Pengeluaran',
            data: labels.length ? expSeries : [0],
            backgroundColor: chartType === 'bar' ? 'rgba(239,68,68,0.75)' : 'rgba(239,68,68,0.15)',
            borderColor: '#ef4444',
            borderWidth: 2,
            borderRadius: 6,
            tension: 0.35,
            fill: chartType === 'line'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: tickColor } } },
        scales: {
          x: { ticks: { color: tickColor }, grid: { color: gridColor } },
          y: {
            beginAtZero: true,
            ticks: {
              color: tickColor,
              callback: v => (v >= 1000000 ? `${(v / 1000000).toFixed(1)}jt` : v >= 1000 ? `${Math.round(v / 1000)}rb` : v)
            },
            grid: { color: gridColor }
          }
        }
      }
    });
  } catch (err) {
    console.warn(err.message);
  }
}

export function renderReports() {
  const omzetEl = document.getElementById('kpi-omzet');
  if (!omzetEl) return;

  const { start, end } = getDateRange();
  document.getElementById('rep-range-label').textContent = `Periode: ${start} s/d ${end}`;

  const trxList = getTrx().filter(t => {
    const d = normalizeDate(t.tanggal);
    return d >= start && d <= end;
  });
  const expList = getExp().filter(e => {
    const d = normalizeDate(e.tanggal);
    return d >= start && d <= end;
  });

  const totalOmzet = trxList.reduce((s, t) => s + (Number(t.total_bayar) || 0), 0);
  const totalHpp = trxList.reduce((s, t) => s + (Number(t.total_hpp) || 0), 0);
  const labaKotor = totalOmzet - totalHpp;
  const totalExp = expList.reduce((s, e) => s + (Number(e.nominal) || 0), 0);
  const labaBersih = labaKotor - totalExp;

  omzetEl.textContent = formatRupiah(totalOmzet);
  document.getElementById('kpi-trx-count').textContent = `${trxList.length} transaksi`;
  document.getElementById('kpi-hpp').textContent = formatRupiah(totalHpp);
  document.getElementById('kpi-kotor').textContent = formatRupiah(labaKotor);
  document.getElementById('kpi-exp').textContent = formatRupiah(totalExp);
  document.getElementById('kpi-exp-count').textContent = `${expList.length} catatan biaya`;

  const bersihEl = document.getElementById('kpi-bersih');
  bersihEl.textContent = formatRupiah(labaBersih);
  bersihEl.style.color = labaBersih >= 0 ? 'var(--success)' : 'var(--danger)';

  const daily = new Map();
  trxList.forEach(t => {
    const d = normalizeDate(t.tanggal);
    if (!daily.has(d)) daily.set(d, { omzet: 0, exp: 0 });
    daily.get(d).omzet += Number(t.total_bayar) || 0;
  });
  expList.forEach(e => {
    const d = normalizeDate(e.tanggal);
    if (!daily.has(d)) daily.set(d, { omzet: 0, exp: 0 });
    daily.get(d).exp += Number(e.nominal) || 0;
  });

  const sortedDates = [...daily.keys()].sort();
  const labels = sortedDates.map(d => d.slice(5));
  const omzetSeries = sortedDates.map(d => daily.get(d).omzet);
  const expSeries = sortedDates.map(d => daily.get(d).exp);
  renderChart(labels, omzetSeries, expSeries);
}

export function initReports() {
  const root = document.getElementById('view-reports');
  if (!root) return;
  if (!initialized) {
    initialized = true;
    injectStyles();
    buildMarkup(root);

    document.getElementById('rep-periods').addEventListener('click', e => {
      const btn = e.target.closest('button[data-p]');
      if (!btn) return;
      period = btn.dataset.p;
      document.querySelectorAll('#rep-periods .rep-pill').forEach(b => b.classList.toggle('active', b === btn));
      document.getElementById('rep-custom-box').classList.toggle('hidden', period !== 'custom');
      renderReports();
    });

    document.getElementById('rep-start').addEventListener('change', renderReports);
    document.getElementById('rep-end').addEventListener('change', renderReports);

    document.getElementById('rep-chart-types').addEventListener('click', e => {
      const btn = e.target.closest('button[data-type]');
      if (!btn) return;
      chartType = btn.dataset.type;
      document.querySelectorAll('#rep-chart-types .rep-pill').forEach(b => b.classList.toggle('active', b === btn));
      renderReports();
    });

    window.addEventListener('app-data-ready', renderReports);
    window.addEventListener('expenses-updated', renderReports);
    window.addEventListener('transactions-updated', renderReports);
  }
  renderReports();
}
