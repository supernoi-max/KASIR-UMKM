export const STORAGE_KEYS = {
  GAS_URL: 'umkm_pos_gas_url',
  THEME: 'umkm_pos_theme',
  SESSION_UNLOCKED: 'umkm_pos_unlocked',
  PIN_HASH_CACHE: 'umkm_pos_pin_hash'
};

export const DEFAULT_PIN = '123456';

export const THEME_PRESETS = [
  { name: 'Ocean Blue', color: '#0ea5e9' },
  { name: 'Emerald Mint', color: '#10b981' },
  { name: 'Royal Purple', color: '#8b5cf6' },
  { name: 'Sunset Coral', color: '#f43f5e' },
  { name: 'Dark Obsidian', color: '#1e293b' }
];

export const DEFAULT_THEME = {
  tema_warna: '#0ea5e9',
  glass_opacity: 0.18,
  glass_blur: 14
};

export function getGasUrl() {
  return (localStorage.getItem(STORAGE_KEYS.GAS_URL) || '').trim();
}

export function setGasUrl(url) {
  localStorage.setItem(STORAGE_KEYS.GAS_URL, String(url || '').trim());
}

export function applyTheme(theme = {}) {
  const root = document.documentElement;
  const color = theme.tema_warna || DEFAULT_THEME.tema_warna;
  const opacity = Number(theme.glass_opacity ?? DEFAULT_THEME.glass_opacity);
  const blur = Number(theme.glass_blur ?? DEFAULT_THEME.glass_blur);

  root.style.setProperty('--accent', color);
  root.style.setProperty('--glass-opacity', String(Math.min(0.4, Math.max(0.1, opacity))));
  root.style.setProperty('--glass-blur', `${Math.min(24, Math.max(4, blur))}px`);

  document.body.classList.toggle('theme-dark', color.toLowerCase() === '#1e293b');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', color);
}

export function saveThemeToLocal(theme) {
  const merged = {
    tema_warna: theme.tema_warna || DEFAULT_THEME.tema_warna,
    glass_opacity: Number(theme.glass_opacity ?? DEFAULT_THEME.glass_opacity),
    glass_blur: Number(theme.glass_blur ?? DEFAULT_THEME.glass_blur)
  };
  localStorage.setItem(STORAGE_KEYS.THEME, JSON.stringify(merged));
}

export function loadSavedTheme() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.THEME);
    const parsed = raw ? JSON.parse(raw) : DEFAULT_THEME;
    applyTheme(parsed);
    return parsed;
  } catch {
    applyTheme(DEFAULT_THEME);
    return DEFAULT_THEME;
  }
}

export function formatRupiah(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(Number(value) || 0);
}
