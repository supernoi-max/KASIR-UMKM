import { getGasUrl } from './config.js';

export async function postGas(action, payload = {}, customUrl = null) {
  const url = (customUrl || getGasUrl()).trim();
  if (!url) {
    throw new Error('URL Google Apps Script belum diatur.');
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, payload })
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: Gagal menghubungi server.`);
  }

  const result = await response.json();
  if (!result || result.ok === false) {
    throw new Error((result && result.error) || 'Terjadi kesalahan pada server.');
  }

  return result.data !== undefined ? result.data : result;
}

export function pingGas(url) {
  return postGas('ping', {}, url);
}

export function initData() {
  return postGas('initData');
}

export function saveTransaction(payload) {
  return postGas('saveTransaction', payload);
}

export function upsertProduct(payload) {
  return postGas('upsertProduct', payload);
}

export function deleteProduct(id) {
  return postGas('deleteProduct', { id });
}

export function addExpense(payload) {
  return postGas('addExpense', payload);
}

export function deleteExpense(id) {
  return postGas('deleteExpense', { id });
}

export function saveSettings(payload) {
  return postGas('saveSettings', payload);
}
