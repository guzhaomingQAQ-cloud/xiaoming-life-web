/* 运动：类型/时长/强度、MET 热量、米饭换算、鼓励 */
import { byTypeDate, byType, putRecord, deleteRecord } from '../db.js';
import { EXERCISES, INTENSITIES, SPORT_ENCOURAGE } from '../data.js';
import { calcExerciseKcal, conversions, convertText } from '../logic.js';
import {
  todayStr, addDaysStr, formatDateCN, friendlyDay, weekdayCN, esc, svg,
  toast, openSheet, uid, num, clamp,
} from '../util.js';

export async function render(el, ctx) {
  const today = ctx.today;
  const weight = Number(ctx.settings.weight) || 65;
  const [todayEx, allEx] = await Promise.all([
    byTypeDate('exercise', today),
    byType('exercise'),
  ]);
  const minutes = Math.round(todayEx.reduce((s, e) => s + (Number(e.minutes) || 0), 0));
  const kcal = Math.round(todayEx.reduce((s, e) => s + (Number(e.kcal) || 0), 0));
  const c = conversions(kcal, weight);
  const idx = Math.floor(Date.now() / 86400000) % SPORT_ENCOURAGE.length;

  const byDate = new Map();
  allEx.forEach((e) => {
    if (!e.date) return;
    const cur = byDate.get(e.date) || { minutes: 0, kcal: 0 };
    cur.minutes += Number(e.minutes) || 0;
    cur.kcal += Number(e.kcal) || 0;
    byDate.set(e.date, cur);
  });
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = addDaysStr(today, -i);
    const v = byDate.get(d) || { minutes: 0, kcal: 0 };
    days.push({ date: d, ...v });
  }

  el.innerHTML = `
    ${todayEx.length ? `
      <section class="card">
        <div class="card-head">
          <div class="card-title">${svg('run')}今天动了</div>
          <span class="pill accent">${todayEx.length} 次</span>
        </div>
        <div class="sport-total">
          <div>
            <div class="sport-big">${minutes}<small>分钟</small></div>
            <div class="hint" style="margin-top:4px">${ctx.settings.weight ? `按 ${weight}kg 估算` : '按 65kg 估算'}</div>
          </div>
          <div style="text-align:right">
            <div class="sport-big" style="color:var(--blue)">${kcal}<small>千卡</small></div>
            <div class="hint" style="margin-top:4px">今天消耗</div>
          </div>
        </div>
        <div class="convert">
          <div><b>${c.rice.toFixed(1)} 碗</b>米饭的热量</div>
          <div><b>${c.milkTea.toFixed(1)} 杯</b>奶茶的热量</div>
        </div>
        <div class="encourage">${SPORT_ENCOURAGE[idx]} 今天一共 ${convertText(kcal, weight)}，晚上好好睡。</div>
        <div class="mt12" style="display:flex;flex-direction:column;gap:8px">
          ${todayEx.map((e) => `<div class="ex-row">
            <span class="ex-ic">${svg('flame')}</span>
            <span class="ex-main">
              <span class="ex-name">${esc(e.exerciseType || '运动')}</span>
              <span class="ex-meta">${num(e.minutes)} 分钟 · ${esc(e.intensity || '正常')}</span>
            </span>
            <span class="ex-kcal">${Math.round(e.kcal)} 千卡</span>
            <button class="food-del" type="button" data-del-ex="${e.id}" aria-label="删除">${svg('x')}</button>
          </div>`).join('')}
        </div>
        <button class="btn btn-soft btn-block mt12" type="button" id="addEx">${svg('plus')}再记一次</button>
      </section>` : `
      <section class="card" style="text-align:center;padding:26px 18px">
        <div class="checkin-icon" style="margin-bottom:12px">${svg('run')}</div>
        <div style="font-size:18px;font-weight:750">今天还没动</div>
        <div class="hint mt8" style="max-width:250px;margin:8px auto 0">不用很久，20 分钟快走也算。动完这里会把它换算成米饭和奶茶，看着更有感觉。</div>
        <button class="btn btn-primary btn-block mt16" type="button" id="addEx">${svg('flame')}记一次运动</button>
      </section>`}

    <section class="card">
      <div class="card-head">
        <div class="card-title">${svg('calendar')}最近 7 天</div>
        <span class="card-sub">${ctx.settings.weight ? `${weight}kg` : '65kg'}</span>
      </div>
      ${days.map((d) => `<div class="hist-row">
        <span class="hist-date">${friendlyDay(d.date)}</span>
        <span class="hist-bar"><i style="width:${clamp((d.minutes / 60) * 100, d.minutes ? 4 : 0, 100)}%;${d.minutes ? '' : 'opacity:.15'}"></i></span>
        <span class="hist-score" style="width:auto;color:var(--muted);font-weight:600">${d.minutes ? `${Math.round(d.minutes)} 分钟` : '—'}</span>
      </div>`).join('')}
    </section>

    <div class="empty tiny" style="padding:0">消耗按 MET × 体重 × 时长估算，体重在设置里改。</div>
  `;

  el.querySelector('#addEx')?.addEventListener('click', () => openSportSheet(ctx, { onSaved: () => ctx.refresh() }));
  el.querySelectorAll('[data-del-ex]').forEach((b) => {
    b.addEventListener('click', async () => {
      await deleteRecord(b.dataset.delEx);
      toast('已删除');
      ctx.refresh();
    });
  });
}

/* 供运动页和 22:00 打卡页共用 */
export function openSportSheet(ctx, { onSaved = null } = {}) {
  const weight = Number(ctx.settings.weight) || 65;
  let type = '快走';
  let intensity = '正常';

  const sheet = openSheet({
    title: '记一次运动',
    body: `
      <div class="field">
        <label>运动类型</label>
        <div class="chips" id="exTypes">
          ${EXERCISES.map((e) => `<button type="button" class="chip ${e.n === type ? 'active' : ''}" data-type="${esc(e.n)}">${esc(e.n)}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label>时长（分钟）</label>
        <input class="input" id="exMinutes" type="number" inputmode="numeric" min="1" max="600" placeholder="30">
      </div>
      <div class="field">
        <label>强度</label>
        <div class="seg" id="exInt">
          ${INTENSITIES.map((i) => `<button type="button" data-int="${i.key}" class="${i.key === intensity ? 'active' : ''}">${i.key}</button>`).join('')}
        </div>
      </div>
      <div class="card" style="box-shadow:none;background:var(--surface-2);padding:13px 15px">
        <div class="between">
          <span class="small muted">按 ${weight}kg 估算</span>
          <span style="font-size:20px;font-weight:750;color:var(--blue)" id="exPreview">0 千卡</span>
        </div>
        <div class="hint mt4" id="exConvert">记完换算成米饭和奶茶</div>
      </div>
    `,
    footer: `<button class="btn btn-primary btn-block" type="button" id="saveEx" disabled>记下这次运动</button>`,
    onMount({ body, foot, close }) {
      const minutesEl = body.querySelector('#exMinutes');
      const preview = body.querySelector('#exPreview');
      const convert = body.querySelector('#exConvert');
      const saveBtn = foot.querySelector('#saveEx');

      function update() {
        const m = Number(minutesEl.value) || 0;
        const k = calcExerciseKcal({ type, minutes: m, intensity, weight });
        preview.textContent = `${k} 千卡`;
        const c = conversions(k, weight);
        convert.textContent = m > 0 ? `约 ${c.rice.toFixed(1)} 碗米饭 / ${c.milkTea.toFixed(1)} 杯奶茶` : '记完换算成米饭和奶茶';
        saveBtn.disabled = m <= 0;
      }

      body.querySelectorAll('[data-type]').forEach((b) => {
        b.addEventListener('click', () => {
          type = b.dataset.type;
          body.querySelectorAll('[data-type]').forEach((x) => x.classList.toggle('active', x === b));
          update();
        });
      });
      body.querySelectorAll('[data-int]').forEach((b) => {
        b.addEventListener('click', () => {
          intensity = b.dataset.int;
          body.querySelectorAll('[data-int]').forEach((x) => x.classList.toggle('active', x === b));
          update();
        });
      });
      minutesEl.addEventListener('input', update);
      setTimeout(() => minutesEl.focus(), 320);

      saveBtn.addEventListener('click', async () => {
        const m = Math.round(Number(minutesEl.value) || 0);
        if (m <= 0) return;
        const k = calcExerciseKcal({ type, minutes: m, intensity, weight });
        await putRecord({
          id: `ex-${uid()}`,
          type: 'exercise',
          date: ctx.today,
          exerciseType: type,
          minutes: m,
          intensity,
          weight,
          kcal: k,
          createdAt: Date.now(),
        });
        close();
        toast(`记下了：${type} ${m} 分钟，约 ${k} 千卡`, 'good');
        if (onSaved) onSaved();
      });

      update();
    },
  });
  return sheet;
}
