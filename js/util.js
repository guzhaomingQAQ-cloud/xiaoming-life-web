/* 通用工具：日期、格式化、弹层、Toast、图片压缩、下载 */
const DAY = 86400000;

export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export const sum = (arr, f = (x) => x) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);

export const pad2 = (n) => String(n).padStart(2, '0');

export function ymd(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
export function todayStr() {
  return ymd(new Date());
}
export function parseYmd(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
export function addDaysStr(s, n) {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}
export function addMonthsStr(s, n) {
  const d = parseYmd(s + '-01');
  d.setMonth(d.getMonth() + n);
  return ymd(d).slice(0, 7);
}
export function monthStr(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}
export function monthLabel(m) {
  const [y, mm] = m.split('-');
  return `${y}年${Number(mm)}月`;
}
export function daysInMonth(m) {
  const [y, mm] = m.split('-').map(Number);
  return new Date(y, mm, 0).getDate();
}
export function weekdayCN(s) {
  return '日一二三四五六'[parseYmd(s).getDay()];
}
export function formatDateCN(s) {
  const d = parseYmd(s);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
export function formatFullCN(s) {
  return `${formatDateCN(s)} 周${weekdayCN(s)}`;
}
export function friendlyDay(s) {
  const t = todayStr();
  if (s === t) return '今天';
  if (s === addDaysStr(t, -1)) return '昨天';
  if (s === addDaysStr(t, -2)) return '前天';
  if (s === addDaysStr(t, 1)) return '明天';
  return formatDateCN(s);
}
export function timeLabel(ts) {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
export function friendlyTime(ts) {
  const d = new Date(ts);
  const ds = ymd(d);
  if (ds === todayStr()) return `今天 ${timeLabel(ts)}`;
  return `${formatDateCN(ds)} ${timeLabel(ts)}`;
}
export function greeting() {
  const h = new Date().getHours();
  if (h < 5) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  if (h < 23) return '晚上好';
  return '该休息了';
}
export function nowTs() {
  return Date.now();
}

export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

export function money(n) {
  const v = Number(n) || 0;
  const s = v.toFixed(2).replace(/\.?0+$/, '');
  return `¥${s === '' || s === '-0' ? '0' : s}`;
}
export function num(n, digits = 0) {
  const v = Number(n) || 0;
  if (digits <= 0) return String(Math.round(v));
  return v.toFixed(digits).replace(/\.?0+$/, '');
}
export function kcal(n) {
  return `${Math.round(Number(n) || 0)}`;
}

export function svg(name, cls = '') {
  return `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

/* ---------- Toast ---------- */
export function toast(msg, type = '') {
  const root = document.getElementById('toastRoot');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity .25s, transform .25s';
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    setTimeout(() => el.remove(), 260);
  }, 2600);
}

/* ---------- 滚动锁 ---------- */
let lockCount = 0;
let lastOverflow = '';
function lockScroll() {
  if (lockCount === 0) {
    lastOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  lockCount++;
}
function unlockScroll() {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount === 0) document.body.style.overflow = lastOverflow;
}

/* ---------- 底部弹层 ---------- */
export function openSheet({ title = '', body = '', footer = '', onMount = null, className = '', onClose = null } = {}) {
  const root = document.getElementById('sheetRoot');
  const overlay = document.createElement('div');
  overlay.className = 'sheet-overlay';
  overlay.innerHTML = `
    <div class="sheet-card ${className}" role="dialog" aria-modal="true">
      <div class="sheet-grab"></div>
      <div class="sheet-head">
        <div class="sheet-title">${esc(title)}</div>
        <button class="icon-btn sheet-close" type="button" aria-label="关闭">${svg('x')}</button>
      </div>
      <div class="sheet-body"></div>
      ${footer ? '<div class="sheet-foot"></div>' : ''}
    </div>`;
  const card = overlay.querySelector('.sheet-card');
  const bodyEl = overlay.querySelector('.sheet-body');
  const footEl = overlay.querySelector('.sheet-foot');
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else if (body instanceof Node) bodyEl.appendChild(body);
  if (footer && footEl) {
    if (typeof footer === 'string') footEl.innerHTML = footer;
    else if (footer instanceof Node) footEl.appendChild(footer);
  }
  root.appendChild(overlay);
  lockScroll();
  requestAnimationFrame(() => overlay.classList.add('show'));

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    overlay.classList.remove('show');
    unlockScroll();
    document.removeEventListener('keydown', onKey);
    setTimeout(() => {
      overlay.remove();
      if (onClose) {
        try { onClose(); } catch (e) { console.error(e); }
      }
    }, 240);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  overlay.querySelector('.sheet-close')?.addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  const api = { overlay, card, body: bodyEl, foot: footEl, close };
  if (onMount) onMount(api);
  return api;
}

export function closeAllSheets() {
  document.querySelectorAll('.sheet-overlay').forEach((el) => el.remove());
  lockCount = 0;
  document.body.style.overflow = lastOverflow || '';
}

/* ---------- 模态确认 ---------- */
export function modal({ title = '', text = '', ok = '确定', cancel = '取消', danger = false, hideCancel = false } = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-card" role="alertdialog" aria-modal="true">
        <div class="modal-title">${esc(title)}</div>
        ${text ? `<div class="modal-text">${esc(text)}</div>` : ''}
        <div class="modal-actions">
          ${hideCancel ? '' : `<button class="btn" type="button" data-cancel>${esc(cancel)}</button>`}
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-ok>${esc(ok)}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    lockScroll();
    requestAnimationFrame(() => overlay.classList.add('show'));
    const finish = (v) => {
      overlay.classList.remove('show');
      unlockScroll();
      setTimeout(() => overlay.remove(), 220);
      resolve(v);
    };
    overlay.querySelector('[data-ok]').addEventListener('click', () => finish(true));
    overlay.querySelector('[data-cancel]')?.addEventListener('click', () => finish(false));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(false); });
  });
}
export const confirmDialog = modal;

/* ---------- 图片 ---------- */
export function readAsDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
}
export function readFileText(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsText(file);
  });
}
function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('图片读取失败'));
    img.src = src;
  });
}
export async function compressImage(file, maxSide = 1000, quality = 0.72, format = null) {
  if (!file || !/^image\//.test(file.type || '')) return file;
  try {
    const dataUrl = await readAsDataURL(file);
    const img = await loadImage(dataUrl);
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (!w || !h) return file;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const type = format || (file.type === 'image/png' ? 'image/png' : 'image/jpeg');
    const blob = await new Promise((r) => canvas.toBlob(r, type, quality));
    return blob || file;
  } catch {
    return file;
  }
}
export function blobToDataURL(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}
export async function dataURLToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
export async function downloadText(text, filename, type = 'application/json') {
  const native = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.shareFile;
  if (native) {
    try {
      native.postMessage({ name: filename || '生活手账备份.json', text });
      return;
    } catch (e) {
      console.warn('native share failed, fallback to download', e);
    }
  }
  downloadBlob(new Blob([text], { type }), filename);
}

export async function shareFile(blob, filename, text = '') {
  try {
    const file = new File([blob], filename, { type: blob.type || 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: '分享给豆包', text });
      return true;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return true;
  }
  return false;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      return true;
    } catch {
      return false;
    }
  }
}

export function debounce(fn, wait = 200) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

export function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
export function isStandalone() {
  if (window.__NATIVE_APP__) return true;
  return window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}
