/* 健康分：今天的实时分 + 历史结算 + 评分规则 */
import { byTypeDate, byType } from '../db.js';
import { healthScore, scoreText } from '../logic.js';
import {
  todayStr, addDaysStr, friendlyDay, weekdayCN, esc, svg, clamp, openSheet,
} from '../util.js';

export async function render(el, ctx) {
  const today = ctx.today;
  const target = Number(ctx.settings.calorieTarget) || 2000;
  const [meals, exs, stored] = await Promise.all([
    byTypeDate('meal', today),
    byTypeDate('exercise', today),
    byType('score'),
  ]);
  const h = healthScore(meals, exs, target);
  const hasData = meals.length > 0 || exs.length > 0;
  const danger = hasData && (h.total < 50 || h.diet.score < 25);
  const tagClass = danger ? 'warn' : h.total >= 70 ? '' : 'mid';
  const tagText = !hasData ? '还没记录' : danger ? '危险' : h.total >= 85 ? '很好' : h.total >= 70 ? '不错' : '及格';

  const scoreMap = new Map(stored.map((s) => [s.date, s]));
  const history = [];
  for (let i = 0; i < 14; i++) {
    const d = addDaysStr(today, -i);
    if (d === today) {
      if (hasData) history.push({ date: d, total: h.total, danger: danger, live: true });
    } else {
      const s = scoreMap.get(d);
      if (s) history.push({ date: d, total: s.total, danger: s.danger, live: false });
    }
  }

  const diet = h.diet;
  const bars = [
    { label: '热量控制', val: diet.cal, max: 25 },
    { label: '蔬菜水果', val: diet.veg, max: 15 },
    { label: '蛋白质', val: diet.protein, max: 15 },
    { label: '三餐齐全', val: diet.coverage, max: 15 },
    { label: '运动', val: h.exercise.score, max: 30 },
  ];

  el.innerHTML = `
    <section class="card">
      <div class="score-hero">
        <div>
          ${hasData ? `<div class="score-big">${h.total}<small>/100</small></div>
            <div style="margin-top:8px"><span class="tag ${tagClass}">${tagText}</span></div>`
            : '<div class="score-empty">?</div>'}
        </div>
        <div class="score-side">
          <div style="font-size:14px;font-weight:700">${hasData ? scoreText(h.total) : '今天还没记录'}</div>
          <div class="hint mt4">${hasData ? `吃了 ${Math.round(diet.total)} 千卡 · 动了 ${h.exercise.minutes} 分钟` : '记了饮食和运动，这里会实时算给你看'}</div>
        </div>
      </div>

      ${hasData ? `<div class="mt16">
        ${bars.map((b) => `<div class="bar-row">
          <span>${b.label}</span>
          <span class="bar"><i style="width:${clamp((b.val / b.max) * 100, 0, 100)}%"></i></span>
          <span class="v">${Math.round(b.val)}/${b.max}</span>
        </div>`).join('')}
        ${diet.penalty > 0 ? `<div class="bar-row">
          <span style="color:var(--red)">扣分</span>
          <span class="bar"><i style="width:${clamp((diet.penalty / 20) * 100, 0, 100)}%;background:var(--red)"></i></span>
          <span class="v" style="color:var(--red)">-${diet.penalty}</span>
        </div>` : ''}
        <div class="divider mt8"></div>
        <div class="between mt8">
          <span class="small">饮食 <b>${diet.score}/70</b></span>
          <span class="small">运动 <b>${h.exercise.score}/30</b></span>
        </div>
        ${danger ? `<div class="banner danger mt12">${svg('info')}<span>今天的分数偏低。${diet.score < 25 ? '先补一顿有蔬菜和蛋白质的饭，别用油炸和甜食凑。' : '出门走 20 分钟，分数会好看很多。'}</span></div>` : ''}
      </div>` : `<div class="mt16" style="display:flex;gap:9px">
        <button class="btn btn-soft" style="flex:1" type="button" data-go="diet">${svg('bowl')}记饮食</button>
        <button class="btn btn-soft" style="flex:1" type="button" data-go="sport">${svg('run')}记运动</button>
      </div>`}
    </section>

    <section class="card">
      <div class="card-head">
        <div class="card-title">${svg('calendar')}最近 14 天</div>
        <span class="card-sub">每天第一次打开时结算昨天</span>
      </div>
      ${history.length ? history.map((x) => `<div class="hist-row">
        <span class="hist-date">${x.date === today ? '今天' : friendlyDay(x.date)}</span>
        <span class="hist-bar"><i class="${x.total < 50 ? 'low' : ''}" style="width:${clamp(x.total, 3, 100)}%"></i></span>
        <span class="hist-score">${x.total}</span>
      </div>`).join('') : `<div class="empty"><div class="big">📊</div>还没有历史分数<br>从今天开始记录，明天就能看到</div>`}
    </section>

    <button class="wx-action" type="button" id="rulesBtn" style="width:100%">
      <span class="wx-action-ic">${svg('info')}</span>
      <span class="wx-action-txt"><b>评分规则</b><small>70 饮食 + 30 运动，怎么算、怎么扣</small></span>
      <span class="wx-chev">${svg('right')}</span>
    </button>
  `;

  el.querySelectorAll('[data-go]').forEach((b) => {
    b.addEventListener('click', () => ctx.navigate(b.dataset.go));
  });
  el.querySelector('#rulesBtn')?.addEventListener('click', () => {
    openSheet({
      title: '评分规则',
      body: `<div class="wx-rules">
        <p><b>饮食 70 分</b><br>热量接近目标 25 分；有蔬菜水果 15 分；有蛋白质 15 分；早中晚齐全 15 分。油炸、甜食、含糖饮料、加工肉会扣分，最多扣 20 分。</p>
        <p><b>运动 30 分</b><br>按当天运动总时长给分，60 分钟以上满分。</p>
        <p><b>危险线</b><br>总分低于 50，或饮食低于 25，就会提醒你改一改。</p>
        <p>每日热量目标现在是 <b>${target} 千卡</b>，可以在设置里改。</p>
      </div>`,
    });
  });
}
