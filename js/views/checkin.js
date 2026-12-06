/* 22:00 晚间打卡：运动问一句，学习收个尾 */
import { byTypeDate, putRecord } from '../db.js';
import { STUDY_BAD, STUDY_GOOD } from '../data.js';
import { convertText } from '../logic.js';
import {
  formatFullCN, esc, svg, toast, uid, num,
} from '../util.js';
import { openSportSheet } from './sport.js';
import { riderSVG } from '../mascot.js';

export async function render(el, ctx) {
  const today = ctx.today;
  const [exs, studies] = await Promise.all([
    byTypeDate('exercise', today),
    byTypeDate('study', today),
  ]);
  const minutes = Math.round(exs.reduce((s, e) => s + (Number(e.minutes) || 0), 0));
  const kcal = Math.round(exs.reduce((s, e) => s + (Number(e.kcal) || 0), 0));
  const studyCount = studies.filter((s) => (s.content || '').trim()).length;
  let sportSkipped = false;

  el.innerHTML = `
    <div class="checkin">
      <div class="between">
        <span class="tiny muted">${formatFullCN(today)} · 22:00 打卡</span>
        <button class="btn btn-ghost btn-sm" type="button" data-close>关闭</button>
      </div>

      <div class="checkin-hero">
        <div class="checkin-rider">
          ${ctx.settings.mascotDataUrl ? `<img class="rider-img" src="${ctx.settings.mascotDataUrl}" alt="骑士小伙伴">` : riderSVG('sleep')}
        </div>
        <div class="checkin-title">${ctx.settings.lastCheckin === today ? '今天已经打过卡了' : '晚上好，收个尾'}</div>
        <div class="checkin-sub">${ctx.settings.lastCheckin === today ? '想补记还可以继续，记完再点一次完成。' : '回答两个小问题，今天就算好好收尾了。'}</div>
      </div>

      <section class="card">
        <div class="card-head">
          <div class="card-title">${svg('run')}今天运动了吗</div>
          <span class="pill ${exs.length ? 'accent' : ''}">${exs.length ? '已记录' : '待回答'}</span>
        </div>
        ${exs.length ? `
          <div class="banner good">${svg('check')}<span><b>动了 ${minutes} 分钟，消耗约 ${kcal} 千卡。</b><br>${convertText(kcal, ctx.settings.weight)}，今天这步没白走。</span></div>
          <button class="btn btn-soft btn-block mt12" type="button" id="addMore">${svg('plus')}再补记一次</button>
        ` : `
          <div class="choice-grid">
            <button class="choice-btn yes" type="button" data-yes>${svg('check')}有，动了</button>
            <button class="choice-btn no" type="button" data-no>${svg('x')}没有</button>
          </div>
          <div class="hint mt12" id="sportHint">选「有」就填类型和时长，它会帮你算消耗。</div>
        `}
      </section>

      <section class="card">
        <div class="card-head">
          <div class="card-title">${svg('book')}今天学了吗</div>
          <span class="pill ${studyCount ? 'accent' : ''}">${studyCount ? `${studyCount} 条` : '还没学'}</span>
        </div>
        ${studyCount ? `
          <div class="study-msg good">${STUDY_GOOD}</div>
          <div class="study-entry mt8">${esc(studies.filter((s) => (s.content || '').trim()).slice(-1)[0].content)}</div>
          <button class="btn btn-soft btn-block mt12" type="button" id="moreStudy">${svg('plus')}再记一条</button>
        ` : `
          <div class="study-msg bad">${STUDY_BAD}</div>
          <textarea class="input mt12" id="checkinStudy" maxlength="500" placeholder="现在补一句也不算晚：今天看了什么、背了什么…"></textarea>
          <button class="btn btn-primary btn-block mt8" type="button" id="saveStudy">${svg('check')}补记一条</button>
        `}
      </section>

      <button class="btn btn-primary btn-block" type="button" id="finish" style="padding:15px;font-size:15px">完成打卡，去睡觉</button>
      <div class="empty tiny" style="padding:0">打完卡，今天的运动和学习就都收好了。</div>
    </div>
  `;

  el.querySelector('[data-close]')?.addEventListener('click', () => ctx.navigate('home'));

  el.querySelector('[data-yes]')?.addEventListener('click', () => {
    openSportSheet(ctx, {
      onSaved: () => {
        toast('记下了，今天动过了', 'good');
        ctx.refresh();
      },
    });
  });
  el.querySelector('[data-no]')?.addEventListener('click', () => {
    sportSkipped = true;
    const grid = el.querySelector('.choice-grid');
    const hint = el.querySelector('#sportHint');
    if (grid) grid.remove();
    if (hint) {
      hint.className = 'banner info mt8';
      hint.innerHTML = `${svg('info')}<span>那今天先这样，明天哪怕快走 20 分钟也算。想改主意，去「运动」页补记。</span>`;
    }
  });
  el.querySelector('#addMore')?.addEventListener('click', () => {
    openSportSheet(ctx, { onSaved: () => ctx.refresh() });
  });

  el.querySelector('#saveStudy')?.addEventListener('click', async () => {
    const input = el.querySelector('#checkinStudy');
    const content = (input.value || '').trim();
    if (!content) { toast('写一句就行，哪怕几个字'); input.focus(); return; }
    await putRecord({
      id: `study-${uid()}`,
      type: 'study',
      date: today,
      content,
      createdAt: Date.now(),
    });
    toast('补上了，今天没白过', 'good');
    ctx.refresh();
  });
  el.querySelector('#moreStudy')?.addEventListener('click', () => {
    const card = el.querySelector('#moreStudy').closest('.card');
    if (card.querySelector('textarea')) return;
    const ta = document.createElement('textarea');
    ta.className = 'input mt12';
    ta.id = 'checkinStudy';
    ta.maxLength = 500;
    ta.placeholder = '再记一条…';
    card.appendChild(ta);
    const btn = document.createElement('button');
    btn.className = 'btn btn-primary btn-block mt8';
    btn.innerHTML = `${svg('check')}记下`;
    btn.addEventListener('click', async () => {
      const content = (ta.value || '').trim();
      if (!content) { toast('写一句'); return; }
      await putRecord({ id: `study-${uid()}`, type: 'study', date: today, content, createdAt: Date.now() });
      toast('记下了', 'good');
      ctx.refresh();
    });
    card.appendChild(btn);
    ta.focus();
  });

  el.querySelector('#finish')?.addEventListener('click', async () => {
    await ctx.saveSettings({ lastCheckin: today });
    toast('晚安，明天见', 'good');
    setTimeout(() => ctx.navigate('home'), 300);
  });
}
