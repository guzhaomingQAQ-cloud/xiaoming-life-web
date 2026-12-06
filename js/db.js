/* IndexedDB 数据层：全部数据只存在本机浏览器 */
import { blobToDataURL, dataURLToBlob } from './util.js';

const DB_NAME = 'life-app';
const DB_VERSION = 1;
let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('records')) {
        const s = db.createObjectStore('records', { keyPath: 'id' });
        s.createIndex('type', 'type', { unique: false });
        s.createIndex('date', 'date', { unique: false });
        s.createIndex('type_date', ['type', 'date'], { unique: false });
      }
      if (!db.objectStoreNames.contains('photos')) {
        db.createObjectStore('photos', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function reqProm(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/* ---------- records ---------- */
export async function putRecord(rec) {
  const db = await openDB();
  const tx = db.transaction('records', 'readwrite');
  tx.objectStore('records').put(rec);
  await txDone(tx);
  return rec;
}
export async function getRecord(id) {
  const db = await openDB();
  return reqProm(db.transaction('records').objectStore('records').get(id));
}
export async function deleteRecord(id) {
  const db = await openDB();
  const tx = db.transaction('records', 'readwrite');
  tx.objectStore('records').delete(id);
  await txDone(tx);
}
export async function byType(type) {
  const db = await openDB();
  return reqProm(db.transaction('records').objectStore('records').index('type').getAll(type));
}
export async function byDate(date) {
  const db = await openDB();
  return reqProm(db.transaction('records').objectStore('records').index('date').getAll(date));
}
export async function byTypeDate(type, date) {
  const db = await openDB();
  return reqProm(db.transaction('records').objectStore('records').index('type_date').getAll([type, date]));
}
export async function byTypeMonth(type, month) {
  const all = await byType(type);
  return all.filter((r) => String(r.date || '').startsWith(month));
}
export async function allRecords() {
  const db = await openDB();
  return reqProm(db.transaction('records').objectStore('records').getAll());
}
export async function putRecords(list) {
  const db = await openDB();
  const tx = db.transaction('records', 'readwrite');
  const s = tx.objectStore('records');
  list.forEach((r) => s.put(r));
  await txDone(tx);
}

/* ---------- photos ---------- */
export async function putPhoto(id, blob, meta = {}) {
  const db = await openDB();
  const tx = db.transaction('photos', 'readwrite');
  tx.objectStore('photos').put({ id, blob, createdAt: Date.now(), ...meta });
  await txDone(tx);
  return id;
}
export async function getPhoto(id) {
  if (!id) return null;
  const db = await openDB();
  return reqProm(db.transaction('photos').objectStore('photos').get(id));
}
export async function deletePhoto(id) {
  if (!id) return;
  const db = await openDB();
  const tx = db.transaction('photos', 'readwrite');
  tx.objectStore('photos').delete(id);
  await txDone(tx);
}
export async function allPhotos() {
  const db = await openDB();
  return reqProm(db.transaction('photos').objectStore('photos').getAll());
}

/* ---------- settings ---------- */
export async function getSettings(defaults = {}) {
  const db = await openDB();
  const rows = await reqProm(db.transaction('settings').objectStore('settings').getAll());
  const out = { ...defaults };
  rows.forEach((r) => { out[r.key] = r.value; });
  return out;
}
export async function setSetting(key, value) {
  const db = await openDB();
  const tx = db.transaction('settings', 'readwrite');
  tx.objectStore('settings').put({ key, value });
  await txDone(tx);
}
export async function setSettings(obj) {
  const db = await openDB();
  const tx = db.transaction('settings', 'readwrite');
  const s = tx.objectStore('settings');
  Object.entries(obj).forEach(([key, value]) => s.put({ key, value }));
  await txDone(tx);
}

/* ---------- 备份 ---------- */
export async function exportData({ includePhotos = false } = {}) {
  const [records, settings, photos] = await Promise.all([
    allRecords(),
    getSettings(),
    includePhotos ? allPhotos() : Promise.resolve([]),
  ]);
  const payload = {
    app: 'life-app',
    schema: 1,
    exportedAt: new Date().toISOString(),
    settings,
    records,
    photos: [],
  };
  if (includePhotos) {
    for (const p of photos) {
      try {
        payload.photos.push({ id: p.id, createdAt: p.createdAt, dataUrl: await blobToDataURL(p.blob) });
      } catch { /* 单张失败不影响整体 */ }
    }
  }
  return payload;
}

export async function importData(data, { replace = true } = {}) {
  if (!data || data.app !== 'life-app' || !Array.isArray(data.records)) {
    throw new Error('不是本 App 的备份文件');
  }
  const photoRows = [];
  for (const p of data.photos || []) {
    try {
      const blob = await dataURLToBlob(p.dataUrl);
      photoRows.push({ id: p.id, blob, createdAt: p.createdAt || Date.now() });
    } catch { /* 跳过坏图 */ }
  }
  const db = await openDB();
  const tx = db.transaction(['records', 'photos', 'settings'], 'readwrite');
  const rs = tx.objectStore('records');
  const ps = tx.objectStore('photos');
  const ss = tx.objectStore('settings');
  if (replace) {
    rs.clear();
    ps.clear();
    ss.clear();
  }
  data.records.forEach((r) => rs.put(r));
  photoRows.forEach((p) => ps.put(p));
  Object.entries(data.settings || {}).forEach(([key, value]) => ss.put({ key, value }));
  await txDone(tx);
  return { records: data.records.length, photos: photoRows.length };
}

export async function clearAll() {
  const db = await openDB();
  const tx = db.transaction(['records', 'photos', 'settings'], 'readwrite');
  tx.objectStore('records').clear();
  tx.objectStore('photos').clear();
  tx.objectStore('settings').clear();
  await txDone(tx);
}

export async function counts() {
  const [records, photos] = await Promise.all([allRecords(), allPhotos()]);
  return { records: records.length, photos: photos.length };
}
