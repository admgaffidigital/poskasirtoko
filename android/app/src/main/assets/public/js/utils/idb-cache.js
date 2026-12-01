/**
 * idb-cache.js — Penyimpanan Cache API Persisten berbasis IndexedDB (Mode Turbo Opsi A)
 * - Kapasitas puluhan MB (tidak dibatasi 550 KB seperti localStorage)
 * - Non-blocking asynchronous (UI kasir tetap mulus 60fps saat menyimpan ribuan produk)
 * - Aman di lingkungan tanpa IndexedDB (private mode / test Node.js) dengan fallback diam
 */

const IDB_NAME = 'pos_kasir_turbo_cache_v1';
const IDB_VERSION = 1;
const STORE_NAME = 'api_entries';

let dbPromise = null;
let idbDisabled = false;

export function isIdbSupported() {
  return !idbDisabled && typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openDb() {
  if (!isIdbSupported()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = (e) => {
        const db = e.target.result;
        db.onversionchange = () => {
          try { db.close(); } catch (_) { }
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        idbDisabled = true;
        dbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch (_) {
      idbDisabled = true;
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

/**
 * Muat seluruh entri cache valid (belum melewati staleExpiry) dari IndexedDB
 * @returns {Promise<{ entries: Array<{ key: string, value: any }>, approxBytes: number }>}
 */
export async function idbLoadAllValid(now = Date.now()) {
  const db = await openDb();
  if (!db) return { entries: [], approxBytes: 0 };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        const valid = [];
        const expiredKeys = [];
        let approxBytes = 0;

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          if (row && row.key && row.value && row.value.staleExpiry && now < row.value.staleExpiry) {
            valid.push({ key: row.key, value: row.value });
            approxBytes += Number(row.size || 0);
          } else if (row && row.key) {
            expiredKeys.push(row.key);
          }
        }

        if (expiredKeys.length > 0) {
          idbDeleteKeys(expiredKeys).catch(() => { });
        }
        resolve({ entries: valid, approxBytes });
      };
      req.onerror = () => resolve({ entries: [], approxBytes: 0 });
      tx.onerror = () => resolve({ entries: [], approxBytes: 0 });
      tx.onabort = () => resolve({ entries: [], approxBytes: 0 });
    } catch (_) {
      resolve({ entries: [], approxBytes: 0 });
    }
  });
}

/**
 * Simpan banyak entri sekaligus dalam 1 transaksi IndexedDB
 * @param {Array<{ key: string, value: any }>} entries
 */
export async function idbPutEntries(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return;
  const db = await openDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (let i = 0; i < entries.length; i++) {
        const item = entries[i];
        if (!item || !item.key || !item.value) continue;
        let size = 0;
        try {
          size = item.key.length + JSON.stringify(item.value).length;
        } catch (_) { }
        store.put({ key: item.key, value: item.value, size, savedAt: Date.now() });
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

/**
 * Hapus daftar kunci dari IndexedDB
 * @param {string[]} keys
 */
export async function idbDeleteKeys(keys) {
  if (!Array.isArray(keys) || keys.length === 0) return;
  const db = await openDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (let i = 0; i < keys.length; i++) {
        store.delete(keys[i]);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

/**
 * Kosongkan seluruh store cache IndexedDB
 */
export async function idbClearAll() {
  const db = await openDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}
