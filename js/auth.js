import { DEFAULT_PIN, STORAGE_KEYS } from './config.js';

let pinBuffer = '';
let expectedPinHash = '';
let onUnlockCallback = null;
let listenersBound = false;

export async function hashPin(pin) {
  const data = new TextEncoder().encode(String(pin));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isUnlocked() {
  return sessionStorage.getItem(STORAGE_KEYS.SESSION_UNLOCKED) === '1';
}

export function setExpectedPinHash(hash) {
  if (hash) expectedPinHash = String(hash).toLowerCase();
}

function updateDots(isError = false) {
  const dotsWrap = document.getElementById('pin-dots');
  if (!dotsWrap) return;
  const dots = dotsWrap.querySelectorAll('.pin-dot');
  dots.forEach((dot, idx) => {
    dot.classList.toggle('filled', idx < pinBuffer.length);
    dot.classList.toggle('error', isError);
  });
}

function setPinError(msg = '') {
  const errEl = document.getElementById('pin-error');
  if (errEl) errEl.textContent = msg;
}

export function lockApp() {
  sessionStorage.removeItem(STORAGE_KEYS.SESSION_UNLOCKED);
  pinBuffer = '';
  setPinError('');
  updateDots(false);
  const lockScreen = document.getElementById('lock-screen');
  if (lockScreen) lockScreen.classList.remove('hidden');
}

export function unlockApp() {
  sessionStorage.setItem(STORAGE_KEYS.SESSION_UNLOCKED, '1');
  pinBuffer = '';
  setPinError('');
  updateDots(false);
  const lockScreen = document.getElementById('lock-screen');
  if (lockScreen) lockScreen.classList.add('hidden');
  if (typeof onUnlockCallback === 'function') {
    onUnlockCallback();
  }
}

async function verifyPin() {
  const inputHash = await hashPin(pinBuffer);
  const targetHash = expectedPinHash || localStorage.getItem(STORAGE_KEYS.PIN_HASH_CACHE) || (await hashPin(DEFAULT_PIN));

  if (inputHash === targetHash) {
    unlockApp();
    return;
  }

  const dotsWrap = document.getElementById('pin-dots');
  updateDots(true);
  setPinError('PIN salah. Silakan coba lagi.');
  if (dotsWrap) {
    dotsWrap.classList.remove('shake');
    void dotsWrap.offsetWidth;
    dotsWrap.classList.add('shake');
  }
  setTimeout(() => {
    pinBuffer = '';
    updateDots(false);
  }, 450);
}

function handleDigit(digit) {
  if (pinBuffer.length >= 6) return;
  setPinError('');
  pinBuffer += digit;
  updateDots(false);
  if (pinBuffer.length === 6) {
    verifyPin();
  }
}

function handleAction(action) {
  if (action === 'clear') {
    pinBuffer = '';
    setPinError('');
    updateDots(false);
  } else if (action === 'backspace') {
    pinBuffer = pinBuffer.slice(0, -1);
    setPinError('');
    updateDots(false);
  }
}

function bindEvents() {
  if (listenersBound) return;
  listenersBound = true;

  const numpad = document.getElementById('pin-numpad');
  if (numpad) {
    numpad.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.key) handleDigit(btn.dataset.key);
      if (btn.dataset.action) handleAction(btn.dataset.action);
    });
  }

  document.addEventListener('keydown', (e) => {
    const lockScreen = document.getElementById('lock-screen');
    if (!lockScreen || lockScreen.classList.contains('hidden')) return;
    if (/^\d$/.test(e.key)) handleDigit(e.key);
    else if (e.key === 'Backspace') handleAction('backspace');
    else if (e.key === 'Escape' || e.key === 'Delete') handleAction('clear');
  });
}

export async function initAuth({ onUnlock } = {}) {
  onUnlockCallback = onUnlock || null;
  if (!expectedPinHash) {
    expectedPinHash = localStorage.getItem(STORAGE_KEYS.PIN_HASH_CACHE) || (await hashPin(DEFAULT_PIN));
  }
  bindEvents();

  if (isUnlocked()) {
    unlockApp();
  } else {
    lockApp();
  }
}
