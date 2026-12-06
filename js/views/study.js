/* 学习：每天记一条，0 条和 ≥1 条两套反馈 */
import { byType, putRecord, deleteRecord } from '../db.js';
import { studyInfo, studyStreak } from '../logic.js';
import {
  todayStr, addDaysStr, friendlyDay, formatDateCN, weekdayCN, timeLabel,
  esc, svg, toast, modal, uid,
} from '../util.js';

export async function render(el, ctx) {
  const today = ctx.today;
  const all = await byType('study');
  const todayList = all.filter((s) => s.date === today).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const count = todayList.filter((s) => (s.content || '').trim()).length;
  const info = studyInfo(count);
  const streak = studyStreak(all, today);

  const recent = all
    .filter((s) => s.date !== today && (s.content || '').trim())
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 30);

  const byDate = new Map();
  recent.forEach((s) => {
    if (!byDate.has(s.date)) byDate.set(s.date, []);
    byDate.get(s.date).push(s);
  });

  el.innerHTML = `
    <section class="card">
      <div class="study-msg ${info.tone}">${esc(info.text)}</div>
      <div class="between mt8">
        <span class="small muted">今天 ${count} 条 ${streak > 0 ? `· 连续 ${streak} 天` : ''}</span>
        <span class="pill ${count ? 'accent' : ''}">${count ? '已打卡' : '还没学'}</span>
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <div class="card-title">${svg('book')}今天学了什么</div>
        <span class="card-sub">一句话就行</span>
      </div>
      <textarea class="input" id="studyInput" maxlength="500" placeholder="比如：看了 20 页《人类简史》 / 背了 30 个单词 / 看完一节网课"></textarea>
      <button class="btn btn-primary btn-block mt8" type="button" id="saveStudy">${svg('check')}记下</button>
    </section>

    ${todayList.length ? `<section class="card" style="padding:14px 16px 6px">
      <div class="card-head"><div class="card-title">今天记的</div><span class="pill">${todayList.length}</span></div>
      ${todayList.map((s) => `<div class="study-item">
        <div class="study-date"><span>${timeLabel(s.createdAt)}</span>
          <button class="memo-del" type="button" data-del-study="${s.id}" aria-label="删除">${svg('x')}</button>
        </div>
        <div class="study-entry">${esc(s.content)}</div>
      </div>`).join('')}
    </section>` : ''}

    <section class="card" style="padding:14px 16px 8px">
      <div class="card-head"><div class="card-title">${svg('calendar')}之前学的</div><span class="card-sub">最近 ${byDate.size} 天</span></div>
      ${byDate.size ? [...byDate.entries()].map(([date, list]) => `<div class="study-item">
        <div class="study-date"><span>${friendlyDay(date)} · 周${weekdayCN(date)}</span><span>${list.length} 条</span></div>
        ${list.map((s) => `<div class="study-entry" style="margin-bottom:6px">${esc(s.content)}</div>`).join('')}
      </div>`).join('') : `<div class="empty"><div class="big">📖</div>还没有之前的学习记录<br>今天开始，一天一句</div>`}
    </section>
  `;

  const input = el.querySelector('#studyInput');
  el.querySelector('#saveStudy')?.addEventListener('click', async () => {
    const content = (input.value || '').trim();
    if (!content) { toast('先写一句学了什么'); input.focus(); return; }
    await putRecord({
      id: `study-${uid()}`,
      type: 'study',
      date: today,
      content,
      createdAt: Date.now(),
    });
    toast('记下了，今天没白过', 'good');
    ctx.refresh();
  });

  el.querySelectorAll('[data-del-study]').forEach((b) => {
    b.addEventListener('click', async () => {
      const ok = await modal({ title: '删掉这条学习记录？', text: '删了就找不回来了。', ok: '删除', cancel: '再想想', danger: true });
      if (!ok) return;
      await deleteRecord(b.dataset.delStudy);
      toast('已删除');
      ctx.refresh();
    });
  });
}
