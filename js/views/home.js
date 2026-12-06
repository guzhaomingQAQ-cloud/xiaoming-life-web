/* 首页：天气式大数字 + Q 版骑士小伙伴 + 五个入口 */
import { byTypeDate, byType, putRecord, deleteRecord } from '../db.js';
import {
  healthScore, scoreText, buildAutoPlan, studyStreak,
  budgetInfo, wishPlan, convertText,
} from '../logic.js';
import { SPORT_ENCOURAGE } from '../data.js';
import {
  todayStr, addDaysStr, formatDateCN, weekdayCN, money, esc, svg, toast,
  greeting, friendlyTime, openSheet, uid,
} from '../util.js';
import { riderSVG, riderState } from '../mascot.js';

function sceneText(yScore, hasExercise) {
  if (!yScore || !yScore.danger) return '';
  const dietLow = yScore.diet && yScore.diet.score < 25;
  if (dietLow) {
    return hasExercise
      ? '昨天吃得不太行，今天补点蔬菜和蛋白质；运动已经做了，保持住。'
      : '昨天吃得不太行，今天补点蔬菜和蛋白质，再动一动。';
  }
  return hasExercise
    ? '今天已经动过了，吃得清爽一点，保持住。'
    : '今天早点动一动，把状态拉回来。';
}

export async function render(el, ctx) {
  const today = ctx.today;
  const yesterday = addDaysStr(today, -1);
  const [meals, txs, exs, studies, memosAll, plans, wishes, yScores] = await Promise.all([
    byTypeDate('meal', today),
    byTypeDate('transaction', today),
    byTypeDate('exercise', today),
    byTypeDate('study', today),
    byType('memo'),
    byTypeDate('plan', today),
    byType('wish'),
    byTypeDate('score', yesterday),
  ]);

  const target = Number(ctx.settings.calorieTarget) || 2000;
  const budget = Number(ctx.settings.dailyBudget) || 0;
  const weight = Number(ctx.settings.weight) || 65;
  const health = healthScore(meals, exs, target);
  const hasData = meals.length > 0 || exs.length > 0;
  const kcalTotal = Math.round(health.diet.total);
  const spent = txs.filter((t) => t.kind !== 'income').reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const bInfo = budgetInfo(spent, budget);
  const exMin = exs.reduce((s, e) => s + (Number(e.minutes) || 0), 0);
  const exKcal = exs.reduce((s, e) => s + (Number(e.kcal) || 0), 0);
  const studyCount = studies.filter((s) => (s.content || '').trim()).length;
  const streak = studyStreak(studies, today);
  const auto = buildAutoPlan({ meals, transactions: txs, exercises: exs, studies });
  const manual = plans.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const doneCount = auto.filter((a) => a.done).length + manual.filter((p) => p.done).length;
  const totalCount = auto.length + manual.length;
  const memos = memosAll.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const lastMemo = memos[0];
  const wish = wishes.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
  const wPlan = wish ? wishPlan({ price: wish.price, income: wish.monthlyIncome, fixed: wish.monthlyFixed }) : null;
  const months = wPlan && wPlan.possible && Number.isFinite(wPlan.months) ? wPlan.months : null;
  const yScore = yScores[0];
  const hour = new Date().getHours();
  const showCheckin = hour >= 20 && hour < 24 && ctx.settings.lastCheckin !== today;
  const remaining = target - kcalTotal;

  const mascot = riderState({
    hasData,
    health: health.total,
    danger: health.danger,
    overBudget: budget > 0 && bInfo.over,
    studyCount,
    hour,
    hasExercise: exs.length > 0,
  });
  const riderImg = ctx.settings.mascotDataUrl
    ? `<img class="rider-img" src="${ctx.settings.mascotDataUrl}" alt="骑士小伙伴">`
    : riderSVG(mascot.mood);

  el.innerHTML = `
    <section class="wx-hero">
      <div class="wx-loc"><span>${greeting()}</span><span class="dot"></span><span>${formatDateCN(today)} 周${weekdayCN(today)}</span></div>
      <div class="wx-main">
        <div class="wx-score">
          <div class="wx-label">健康分</div>
          <div class="wx-temp">${hasData ? health.total : '<span class="wx-dash">?</span>'}<span>/100</span></div>
          <div class="wx-status">${hasData ? scoreText(health.total) : '今天还没记录'}</div>
          <div class="wx-diet">${hasData ? `饮食 ${health.diet.score}/70 · 运动 ${health.exercise.score}/30` : '记了饮食和运动，这里会实时算'}</div>
        </div>
        <div class="rider" data-rider tabindex="0" role="button" aria-label="骑士小伙伴">
          <div class="rider-bubble">${esc(mascot.text)}</div>
          ${riderImg}
        </div>
      </div>
      <div class="wx-pills">
        <div class="wx-pill"><b>${kcalTotal}</b><span>千卡 · 今日摄入</span></div>
        <div class="wx-pill"><b>${money(spent)}</b><span>今日支出</span></div>
        <div class="wx-pill"><b>${exMin}</b><span>运动分钟</span></div>
      </div>
    </section>

    ${showCheckin ? `<button class="wx-banner info" type="button" data-go="checkin">
      ${svg('moon')}<span><b>今晚还没打卡。</b>点一下收个尾</span><span class="wx-chev" style="margin-left:auto">${svg('right')}</span>
    </button>` : ''}

    ${yScore && yScore.danger ? `<div class="wx-banner danger">
      ${svg('info')}<span><b>昨晚健康分 ${yScore.total}。</b>${esc(sceneText(yScore, exs.length > 0))}</span>
    </div>` : ''}

    <div class="wx-actions">
      <button class="wx-action" type="button" id="planBtn">
        <span class="wx-action-ic">${svg('check')}</span>
        <span class="wx-action-txt"><b>今日计划</b><small>${doneCount}/${totalCount} 已完成</small></span>
        <span class="wx-chev">${svg('right')}</span>
      </button>
      <button class="wx-action" type="button" id="memoBtn">
        <span class="wx-action-ic">${svg('edit')}</span>
        <span class="wx-action-txt"><b>快速备忘</b><small>${lastMemo ? esc(lastMemo.text) : '记一句'}</small></span>
        <span class="wx-chev">${svg('right')}</span>
      </button>
    </div>

    <div class="wx-grid">
      <button class="wx-tile" type="button" data-go="diet" style="--glow:#FFB27A">
        <div class="wx-tile-head"><span class="wx-tile-ic">${svg('bowl')}</span>饮食</div>
        <div class="wx-tile-val">${kcalTotal}<small>千卡</small></div>
        <div class="wx-tile-sub">目标 ${target} · ${remaining >= 0 ? `还剩 ${remaining}` : `超 ${-remaining}`}</div>
      </button>

      <button class="wx-tile" type="button" data-go="money" style="--glow:#7BE0B0">
        <div class="wx-tile-head"><span class="wx-tile-ic">${svg('wallet')}</span>收支</div>
        <div class="wx-tile-val">${money(spent)}</div>
        <div class="wx-tile-sub">${budget > 0 ? (bInfo.over ? `超预算 ${money(spent - budget)}` : `预算 ${money(budget)}`) : '还没设预算'}</div>
      </button>

      <button class="wx-tile" type="button" data-go="sport" style="--glow:#8FD0FF">
        <div class="wx-tile-head"><span class="wx-tile-ic">${svg('run')}</span>运动</div>
        <div class="wx-tile-val">${exMin}<small>分钟</small></div>
        <div class="wx-tile-sub">${exKcal > 0 ? `${exKcal} 千卡 · ${convertText(exKcal, weight)}` : '今天还没动'}</div>
      </button>

      <button class="wx-tile" type="button" data-go="study" style="--glow:#C3A6FF">
        <div class="wx-tile-head"><span class="wx-tile-ic">${svg('book')}</span>学习</div>
        <div class="wx-tile-val">${studyCount}<small>条</small></div>
        <div class="wx-tile-sub">${streak > 0 ? `连续 ${streak} 天` : '今天还没学'}</div>
      </button>

      <button class="wx-tile wide" type="button" data-go="wish" style="--glow:#FF9EC4">
        <span class="wx-wide-left">
          <span class="wx-tile-ic">${svg('target')}</span>
          <span><span class="wx-tile-head" style="margin-bottom:3px">想要的东西</span><span class="wx-tile-sub" style="display:block">${wish ? esc(wish.name) : '设一个目标'}</span></span>
        </span>
        <span class="wx-wide-val"><b>${months !== null ? months : '—'}</b><span>${months !== null ? '个月' : '还没算'}</span></span>
      </button>
    </div>

    <div class="wx-foot">数据只在这台设备 · v${ctx.version} · 右上角设置里备份</div>
  `;

  el.querySelectorAll('[data-go]').forEach((b) => {
    b.addEventListener('click', () => ctx.navigate(b.dataset.go));
  });
  el.querySelector('#planBtn')?.addEventListener('click', () => openPlanSheet(ctx, auto, manual));
  el.querySelector('#memoBtn')?.addEventListener('click', () => openMemoSheet(ctx, memos));
  const rider = el.querySelector('[data-rider]');
  rider?.addEventListener('click', () => {
    toast(SPORT_ENCOURAGE[Math.floor(Math.random() * SPORT_ENCOURAGE.length)], 'good');
  });
  rider?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toast(SPORT_ENCOURAGE[Math.floor(Math.random() * SPORT_ENCOURAGE.length)], 'good');
    }
  });
}

/* ---------- 今日计划弹层 ---------- */
function openPlanSheet(ctx, auto, plans) {
  let manual = plans.slice();
  openSheet({
    title: '今日计划',
    body: '',
    onClose: () => ctx.refresh(),
    onMount({ body }) {
      function paint() {
        const done = auto.filter((a) => a.done).length + manual.filter((p) => p.done).length;
        const total = auto.length + manual.length;
        body.innerHTML = `
          <div class="between" style="margin-bottom:4px">
            <span class="small">${done}/${total} 已完成</span>
            <span class="tiny">自动 + 手动</span>
          </div>
          <div class="check-list">
            ${auto.map((a) => `<div class="check-row ${a.done ? 'done' : ''}">
              <span class="check-dot">${a.done ? svg('check') : ''}</span>
              <span class="check-text">${esc(a.label)}</span>
              <span class="check-meta">${esc(a.meta)}</span>
            </div>`).join('')}
            ${manual.map((p) => `<div class="check-row manual ${p.done ? 'done' : ''}">
              <button class="check-dot" type="button" data-toggle="${p.id}" aria-label="切换完成">${p.done ? svg('check') : ''}</button>
              <span class="check-text">${esc(p.text)}</span>
              <button class="memo-del" type="button" data-del="${p.id}" aria-label="删除">${svg('x')}</button>
            </div>`).join('')}
          </div>
          ${manual.length < 3 ? `<form class="wx-sheet-add" id="planAdd">
            <input class="input" id="planInput" maxlength="40" placeholder="加一条今天要做的事" autocomplete="off">
            <button class="btn btn-primary btn-sm" type="submit">加</button>
          </form>` : `<div class="hint mt8">手动计划最多 3 条</div>`}
        `;
        bind();
      }

      function bind() {
        body.querySelectorAll('[data-toggle]').forEach((b) => {
          b.addEventListener('click', async () => {
            const rec = manual.find((p) => p.id === b.dataset.toggle);
            if (!rec) return;
            await putRecord({ ...rec, done: !rec.done });
            manual = manual.map((p) => (p.id === rec.id ? { ...p, done: !p.done } : p));
            paint();
          });
        });
        body.querySelectorAll('[data-del]').forEach((b) => {
          b.addEventListener('click', async () => {
            await deleteRecord(b.dataset.del);
            manual = manual.filter((p) => p.id !== b.dataset.del);
            paint();
          });
        });
        body.querySelector('#planAdd')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const input = body.querySelector('#planInput');
          const text = (input.value || '').trim();
          if (!text) return;
          if (manual.length >= 3) return;
          const rec = {
            id: `plan-${uid()}`, type: 'plan', date: ctx.today,
            text, done: false, createdAt: Date.now(),
          };
          await putRecord(rec);
          manual.push(rec);
          paint();
          body.querySelector('#planInput')?.focus();
        });
      }

      paint();
    },
  });
}

/* ---------- 快速备忘弹层 ---------- */
function openMemoSheet(ctx, memos) {
  let list = memos.slice(0, 30);
  openSheet({
    title: '快速备忘',
    body: '',
    onClose: () => ctx.refresh(),
    onMount({ body }) {
      function paint() {
        body.innerHTML = `
          <form class="memo-form" id="memoAdd">
            <input class="input" id="memoInput" maxlength="120" placeholder="想到什么，随手记一句…" autocomplete="off">
            <button class="btn btn-primary btn-sm" type="submit">记下</button>
          </form>
          <div class="mt12">
            ${list.length ? list.map((m) => `<div class="memo-item">
              <span class="memo-time">${friendlyTime(m.createdAt)}</span>
              <span class="memo-text">${esc(m.text)}</span>
              <button class="memo-del" type="button" data-del="${m.id}" aria-label="删除">${svg('x')}</button>
            </div>`).join('') : `<div class="wx-sheet-empty">还没有备忘<br>想到什么随手记一句</div>`}
          </div>
        `;
        bind();
      }

      function bind() {
        body.querySelector('#memoAdd')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const input = body.querySelector('#memoInput');
          const text = (input.value || '').trim();
          if (!text) return;
          const rec = {
            id: `memo-${uid()}`, type: 'memo', date: ctx.today,
            text, createdAt: Date.now(),
          };
          await putRecord(rec);
          list.unshift(rec);
          paint();
          body.querySelector('#memoInput')?.focus();
        });
        body.querySelectorAll('[data-del]').forEach((b) => {
          b.addEventListener('click', async () => {
            await deleteRecord(b.dataset.del);
            list = list.filter((m) => m.id !== b.dataset.del);
            paint();
          });
        });
      }

      paint();
    },
  });
}
