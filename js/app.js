/* 应用外壳：启动、路由、顶栏、底部导航、每日结算 */
import {
  openDB, getSettings, setSettings, setSetting, byTypeDate, putRecord,
} from './db.js';
import { DEFAULT_SETTINGS, APP_VERSION } from './data.js';
import { healthScore } from './logic.js';
import {
  todayStr, addDaysStr, modal, openSheet, isIOS, isStandalone, svg, toast, closeAllSheets,
} from './util.js';
import * as home from './views/home.js';
import * as diet from './views/diet.js';
import * as money from './views/money.js';
import * as sport from './views/sport.js';
import * as study from './views/study.js';
import * as wish from './views/wish.js';
import * as health from './views/health.js';
import * as settings from './views/settings.js';
import * as checkin from './views/checkin.js';

const ROUTES = { home, diet, money, sport, study, wish, health, settings, checkin };
const TITLES = {
  home: '生活', diet: '饮食', money: '收支', sport: '运动',
  study: '学习', wish: '想要的东西', health: '健康分', settings: '设置', checkin: '今晚打卡',
};
const TAB_ROUTES = new Set(['home', 'diet', 'money', 'sport', 'study']);
const BACK_ROUTES = new Set(['wish', 'health', 'settings']);

const state = { settings: {}, route: 'home' };
let renderToken = 0;

const ctx = {
  state,
  get settings() { return state.settings; },
  get today() { return todayStr(); },
  navigate,
  refresh,
  saveSettings,
  version: APP_VERSION,
};

async function saveSettings(patch) {
  Object.assign(state.settings, patch);
  await setSettings(patch);
}

function currentRoute() {
  const raw = (location.hash || '').replace(/^#\/?/, '').split('?')[0].split('/')[0];
  return ROUTES[raw] ? raw : 'home';
}

function navigate(name) {
  const hash = `#/${name}`;
  if (location.hash === hash) {
    renderRoute();
    return;
  }
  location.hash = hash;
}

function updateTabs(name) {
  document.querySelectorAll('#tabbar a').forEach((a) => {
    a.classList.toggle('active', a.dataset.tab === name);
  });
}

function updateSky() {
  const h = new Date().getHours();
  const sky = h < 5 ? 'night' : h < 8 ? 'dawn' : h < 17 ? 'day' : h < 20 ? 'dusk' : 'night';
  document.body.dataset.sky = sky;
  const color = { dawn: '#2A2A55', day: '#235C9E', dusk: '#1E2852', night: '#0A1026' }[sky];
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && color) meta.setAttribute('content', color);
}

async function renderRoute() {
  updateSky();
  const name = currentRoute();
  state.route = name;
  document.body.dataset.route = name;
  const token = ++renderToken;
  const el = document.getElementById('view');
  const titleEl = document.getElementById('pageTitle');
  const backBtn = document.getElementById('backBtn');
  const settingsBtn = document.getElementById('settingsBtn');

  closeAllSheets();
  document.body.classList.toggle('focus-mode', name === 'checkin');
  titleEl.textContent = TITLES[name] || '生活手账';
  backBtn.hidden = !BACK_ROUTES.has(name);
  settingsBtn.hidden = name === 'checkin' || name === 'settings';
  updateTabs(name);

  el.innerHTML = '<div class="loading">正在打开…</div>';
  window.scrollTo(0, 0);

  try {
    await ROUTES[name].render(el, ctx);
  } catch (e) {
    console.error(e);
    if (token === renderToken) {
      el.innerHTML = `<div class="empty"><div class="big">!</div>页面出了点问题：${String(e && e.message || e)}</div>`;
    }
  }
}

function refresh() {
  return renderRoute();
}

/* 每天第一次打开时，把昨天的健康分结算掉 */
async function settleYesterday() {
  const y = addDaysStr(todayStr(), -1);
  const existing = await byTypeDate('score', y);
  if (existing.length) return;
  const [meals, exs] = await Promise.all([
    byTypeDate('meal', y),
    byTypeDate('exercise', y),
  ]);
  if (!meals.length && !exs.length) return;
  const h = healthScore(meals, exs, Number(state.settings.calorieTarget) || 2000);
  await putRecord({
    id: `score-${y}`,
    type: 'score',
    date: y,
    total: h.total,
    diet: h.diet,
    exercise: h.exercise,
    danger: h.danger,
    createdAt: Date.now(),
  });
}

async function checkDanger() {
  const y = addDaysStr(todayStr(), -1);
  const rows = await byTypeDate('score', y);
  const s = rows[0];
  if (!s || !s.danger) return;
  if (state.settings.lastDangerAlert === y) return;
  await setSetting('lastDangerAlert', y);
  setTimeout(async () => {
    const dietPart = s.diet && s.diet.score < 25 ? '特别是吃的这块，分数太低了。' : '';
    const go = await modal({
      title: `昨晚健康分 ${s.total}，有点危险`,
      text: `饮食 ${s.diet ? s.diet.score : 0}/70，运动 ${s.exercise ? s.exercise.score : 0}/30。${dietPart}今天把蔬菜、蛋白质补上，再动一动。`,
      ok: '看看怎么改',
      cancel: '知道了',
    });
    if (go) navigate('health');
  }, 500);
}

function maybeInstallHint() {
  if (!isIOS() || isStandalone()) return;
  if (state.settings.installHintClosed) return;
  setTimeout(() => {
    if (document.querySelector('.sheet-overlay')) return;
    openSheet({
      title: '把「生活」装到主屏幕',
      body: `<div class="ios-install">
        1. 用 <b>Safari</b> 打开这个页面<br>
        2. 点底部中间的「分享」按钮 ${svg('share')}<br>
        3. 往下找到「添加到主屏幕」，点「添加」<br>
        4. 以后从主屏幕的「生活」图标打开，就像 App 一样
      </div>
      <div class="hint">装到主屏幕后，数据会一直在本机，别手动清 Safari 数据。</div>`,
      footer: `<button class="btn" type="button" data-later>以后再说</button>
        <button class="btn btn-primary" type="button" data-ok>知道了</button>`,
      onMount({ foot, close }) {
        foot.querySelector('[data-later]').addEventListener('click', close);
        foot.querySelector('[data-ok]').addEventListener('click', async () => {
          await setSetting('installHintClosed', true);
          state.settings.installHintClosed = true;
          close();
        });
      },
    });
  }, 1600);
}

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const ok = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!ok) return;
  const start = () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW 注册失败', e));
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}

function bindChrome() {
  document.getElementById('settingsBtn').addEventListener('click', () => navigate('settings'));
  document.getElementById('backBtn').addEventListener('click', () => navigate('home'));
  window.addEventListener('hashchange', () => renderRoute());
  let visibleDay = todayStr();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (document.querySelector('.sheet-overlay')) return;
    const d = todayStr();
    if (d !== visibleDay) {
      visibleDay = d;
      settleYesterday().then(renderRoute).catch(() => renderRoute());
    }
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && !document.querySelector('.sheet-overlay')) {
      const d = todayStr();
      if (d !== visibleDay) {
        visibleDay = d;
        settleYesterday().then(renderRoute).catch(() => renderRoute());
      }
    }
  });
  window.addEventListener('unhandledrejection', (e) => {
    console.error(e.reason);
  });
}

async function boot() {
  registerSW();
  try {
    await openDB();
    state.settings = await getSettings(DEFAULT_SETTINGS);
    if (!state.settings.createdAt) {
      await setSetting('createdAt', Date.now());
      state.settings.createdAt = Date.now();
    }
    await settleYesterday();
    bindChrome();
    if (!location.hash) history.replaceState(null, '', '#/home');
    await renderRoute();
    checkDanger();
    maybeInstallHint();
  } catch (e) {
    console.error(e);
    const el = document.getElementById('view');
    el.innerHTML = `<div class="empty"><div class="big">!</div>打不开本地数据：${String(e && e.message || e)}<br>试试用 Safari / Chrome 打开，或检查是否禁用了网站数据。</div>`;
    toast('启动失败，请刷新重试', 'warn');
  }
}

boot();
