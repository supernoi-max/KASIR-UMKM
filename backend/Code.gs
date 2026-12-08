const SHEETS = {
  PRODUK: 'Produk',
  TRANSAKSI: 'Transaksi',
  PENGELUARAN: 'Pengeluaran',
  PENGATURAN: 'Pengaturan'
};

const HEADERS = {
  Produk: ['id', 'sku', 'nama', 'kategori', 'harga_modal', 'harga_jual', 'stok', 'satuan', 'updated_at'],
  Transaksi: ['id', 'tanggal', 'items_json', 'subtotal', 'diskon_persen', 'diskon_nominal', 'pajak_persen', 'pajak_nominal', 'total_bayar', 'total_hpp', 'uang_diterima', 'kembalian', 'metode_bayar'],
  Pengeluaran: ['id', 'tanggal', 'kategori', 'keterangan', 'nominal', 'created_at'],
  Pengaturan: ['key', 'value']
};

function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  Object.keys(HEADERS).forEach(name => {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS[name]);
      sheet.getRange(1, 1, 1, HEADERS[name].length).setFontWeight('bold');
    }
  });

  const settingsSheet = ss.getSheetByName(SHEETS.PENGATURAN);
  if (settingsSheet.getLastRow() <= 1) {
    const defaults = [
      ['nama_toko', 'UMKM Store'],
      ['alamat_toko', 'Jl. Contoh No. 123'],
      ['logo_url', ''],
      ['struk_header', 'Selamat Datang'],
      ['struk_footer', 'Terima kasih telah berbelanja!'],
      ['default_diskon', '0'],
      ['default_pajak', '0'],
      ['tema_warna', '#0ea5e9'],
      ['glass_opacity', '0.18'],
      ['glass_blur', '14'],
      ['pin_hash', sha256Hex_('123456')]
    ];
    settingsSheet.getRange(2, 1, defaults.length, 2).setValues(defaults);
  }
}

function ensureSheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const missing = Object.keys(HEADERS).some(name => !ss.getSheetByName(name));
  if (missing) setupSheets();
}

function doGet() {
  return jsonResponse_({ ok: true, message: 'UMKM POS Glass API Ready' });
}

function doPost(e) {
  try {
    ensureSheets_();
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = body.action;
    const payload = body.payload || {};

    switch (action) {
      case 'ping':
        return jsonResponse_({ ok: true, message: 'Koneksi berhasil' });
      case 'initData':
        return jsonResponse_({ ok: true, data: handleInitData_() });
      case 'saveTransaction':
        return jsonResponse_({ ok: true, data: handleSaveTransaction_(payload) });
      case 'upsertProduct':
        return jsonResponse_({ ok: true, data: handleUpsertProduct_(payload) });
      case 'deleteProduct':
        return jsonResponse_({ ok: true, data: handleDeleteById_(SHEETS.PRODUK, payload.id || payload) });
      case 'addExpense':
        return jsonResponse_({ ok: true, data: handleAddExpense_(payload) });
      case 'deleteExpense':
        return jsonResponse_({ ok: true, data: handleDeleteById_(SHEETS.PENGELUARAN, payload.id || payload) });
      case 'saveSettings':
        return jsonResponse_({ ok: true, data: handleSaveSettings_(payload) });
      default:
        return jsonResponse_({ ok: false, error: 'Action tidak dikenal: ' + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || String(err) });
  }
}

function handleInitData_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return {
    produk: sheetToObjects_(ss.getSheetByName(SHEETS.PRODUK), ['harga_modal', 'harga_jual', 'stok']),
    transaksi: sheetToObjects_(ss.getSheetByName(SHEETS.TRANSAKSI), [
      'subtotal', 'diskon_persen', 'diskon_nominal', 'pajak_persen',
      'pajak_nominal', 'total_bayar', 'total_hpp', 'uang_diterima', 'kembalian'
    ]),
    pengeluaran: sheetToObjects_(ss.getSheetByName(SHEETS.PENGELUARAN), ['nominal']),
    pengaturan: getSettingsMap_(ss.getSheetByName(SHEETS.PENGATURAN))
  };
}

function handleSaveTransaction_(payload) {
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (items.length === 0) throw new Error('Keranjang transaksi kosong');

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const prodSheet = ss.getSheetByName(SHEETS.PRODUK);
    const trxSheet = ss.getSheetByName(SHEETS.TRANSAKSI);

    const prodValues = prodSheet.getDataRange().getValues();
    const prodHeaders = prodValues[0];
    const idIdx = prodHeaders.indexOf('id');
    const namaIdx = prodHeaders.indexOf('nama');
    const stokIdx = prodHeaders.indexOf('stok');
    const modalIdx = prodHeaders.indexOf('harga_modal');
    const updatedIdx = prodHeaders.indexOf('updated_at');

    const rowMap = {};
    for (let i = 1; i < prodValues.length; i++) {
      rowMap[String(prodValues[i][idIdx])] = i;
    }

    let computedHpp = 0;
    const nowIso = new Date().toISOString();

    items.forEach(item => {
      const rowIdx = rowMap[String(item.id)];
      if (rowIdx === undefined) {
        throw new Error('Produk tidak ditemukan: ' + (item.nama || item.id));
      }
      const qty = Number(item.qty) || 0;
      if (qty <= 0) throw new Error('Qty tidak valid untuk: ' + prodValues[rowIdx][namaIdx]);

      const currentStok = Number(prodValues[rowIdx][stokIdx]) || 0;
      if (currentStok < qty) {
        throw new Error('Stok tidak cukup untuk ' + prodValues[rowIdx][namaIdx] + ' (sisa: ' + currentStok + ')');
      }

      prodValues[rowIdx][stokIdx] = currentStok - qty;
      prodValues[rowIdx][updatedIdx] = nowIso;

      const modal = item.harga_modal !== undefined ? Number(item.harga_modal) : Number(prodValues[rowIdx][modalIdx]) || 0;
      computedHpp += modal * qty;
    });

    if (prodValues.length > 1) {
      prodSheet.getRange(2, 1, prodValues.length - 1, prodHeaders.length).setValues(prodValues.slice(1));
    }

    const trx = {
      id: payload.id || generateId_('TRX'),
      tanggal: payload.tanggal || nowIso,
      items_json: JSON.stringify(items),
      subtotal: Number(payload.subtotal) || 0,
      diskon_persen: Number(payload.diskon_persen) || 0,
      diskon_nominal: Number(payload.diskon_nominal) || 0,
      pajak_persen: Number(payload.pajak_persen) || 0,
      pajak_nominal: Number(payload.pajak_nominal) || 0,
      total_bayar: Number(payload.total_bayar) || 0,
      total_hpp: payload.total_hpp !== undefined ? Number(payload.total_hpp) : computedHpp,
      uang_diterima: Number(payload.uang_diterima) || 0,
      kembalian: Number(payload.kembalian) || 0,
      metode_bayar: payload.metode_bayar || 'Tunai'
    };

    trxSheet.appendRow(HEADERS.Transaksi.map(h => trx[h]));
    return trx;
  } finally {
    lock.releaseLock();
  }
}

function handleUpsertProduct_(payload) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.PRODUK);
  const nowIso = new Date().toISOString();
  const product = {
    id: payload.id || generateId_('PRD'),
    sku: String(payload.sku || '').trim(),
    nama: String(payload.nama || '').trim(),
    kategori: String(payload.kategori || 'Umum').trim(),
    harga_modal: Number(payload.harga_modal) || 0,
    harga_jual: Number(payload.harga_jual) || 0,
    stok: Number(payload.stok) || 0,
    satuan: String(payload.satuan || 'pcs').trim(),
    updated_at: nowIso
  };

  if (!product.nama) throw new Error('Nama produk wajib diisi');

  const rowValues = HEADERS.Produk.map(h => product[h]);
  const rowNumber = payload.id ? findRowById_(sheet, payload.id) : -1;

  if (rowNumber > 1) {
    sheet.getRange(rowNumber, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }
  return product;
}

function handleAddExpense_(payload) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.PENGELUARAN);
  const nowIso = new Date().toISOString();
  const expense = {
    id: payload.id || generateId_('EXP'),
    tanggal: payload.tanggal || nowIso.slice(0, 10),
    kategori: String(payload.kategori || 'Operasional').trim(),
    keterangan: String(payload.keterangan || '').trim(),
    nominal: Number(payload.nominal) || 0,
    created_at: nowIso
  };

  if (expense.nominal <= 0) throw new Error('Nominal pengeluaran harus lebih dari 0');

  sheet.appendRow(HEADERS.Pengeluaran.map(h => expense[h]));
  return expense;
}

function handleDeleteById_(sheetName, id) {
  if (!id) throw new Error('ID wajib diisi');
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  const rowNumber = findRowById_(sheet, id);
  if (rowNumber <= 1) throw new Error('Data tidak ditemukan: ' + id);
  sheet.deleteRow(rowNumber);
  return { id: String(id) };
}

function handleSaveSettings_(payload) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.PENGATURAN);
  const values = sheet.getDataRange().getValues();
  const keyRowMap = {};

  for (let i = 1; i < values.length; i++) {
    keyRowMap[String(values[i][0])] = i + 1;
  }

  Object.keys(payload).forEach(key => {
    const val = payload[key] === undefined || payload[key] === null ? '' : String(payload[key]);
    if (keyRowMap[key]) {
      sheet.getRange(keyRowMap[key], 2).setValue(val);
    } else {
      sheet.appendRow([key, val]);
    }
  });

  return getSettingsMap_(sheet);
}

function sheetToObjects_(sheet, numericFields) {
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  const headers = values[0];
  const numSet = new Set(numericFields || []);

  return values.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = numSet.has(h) ? (Number(row[idx]) || 0) : row[idx];
    });
    return obj;
  });
}

function getSettingsMap_(sheet) {
  const values = sheet.getDataRange().getValues();
  const map = {};
  for (let i = 1; i < values.length; i++) {
    const key = String(values[i][0]).trim();
    if (key) map[key] = String(values[i][1]);
  }
  return map;
}

function findRowById_(sheet, id) {
  const values = sheet.getDataRange().getValues();
  const target = String(id);
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === target) return i + 1;
  }
  return -1;
}

function generateId_(prefix) {
  return prefix + '-' + Utilities.getUuid().slice(0, 8).toUpperCase();
}

function sha256Hex_(text) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return digest.map(b => ('0' + ((b < 0 ? b + 256 : b)).toString(16)).slice(-2)).join('');
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
