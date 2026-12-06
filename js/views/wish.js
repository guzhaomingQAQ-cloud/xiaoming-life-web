/* 心愿：目标金额、月收入、固定开销 → 月数 / 每月存 / 每天可花 */
import { byType, putRecord, deleteRecord } from '../db.js';
import { wishPlan } from '../logic.js';
import { money, esc, svg, toast, openSheet, modal, uid } from '../util.js';

export async function render(el, ctx) {
  const wishes = (await byType('wish')).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  el.innerHTML = `
    <div class="wx-page-head">
      <div>
        <div class="wx-page-sub" style="margin-top:0">填目标和收入，算要攒几个月、每天还能花多少</div>
      </div>
      <button class="wx-round-btn" type="button" id="addWish" aria-label="加一个想要的东西">${svg('plus')}</button>
    </div>

    ${wishes.length === 0 ? `<div class="empty"><div class="big">🎯</div>还没有想要的东西<br>一台相机、一次旅行、换台电脑，填进来算算看</div>` : ''}

    ${wishes.map((w) => {
      const p = wishPlan({ price: w.price, income: w.monthlyIncome, fixed: w.monthlyFixed });
      const monthText = p.possible && Number.isFinite(p.months) ? `${p.months}` : '—';
      return `<section class="card wish-card">
        <div class="wish-top">
          <div>
            <div class="wish-name">${esc(w.name)}</div>
            <div class="wish-price">${money(w.price)} · 月入 ${money(w.monthlyIncome)} · 固定开销 ${money(w.monthlyFixed)}</div>
          </div>
          <span class="pill" style="background:var(--pink-soft);color:var(--pink)">${monthText}${p.possible && Number.isFinite(p.months) ? ' 个月' : ''}</span>
        </div>
        <div class="wish-stats">
          <div class="wish-stat"><b>${monthText}</b><span>还需要（月）</span></div>
          <div class="wish-stat"><b>${p.possible ? money(p.monthlySave) : '—'}</b><span>每月要存</span></div>
          <div class="wish-stat"><b>${p.possible ? money(p.daily) : '—'}</b><span>每天可花</span></div>
        </div>
        ${!p.possible ? `<div class="banner danger mt12">${svg('info')}<span>月收入减去固定开销不大于 0，这个目标暂时算不出来。先把收入或开销填准。</span></div>` : ''}
        <div class="wish-actions">
          <button class="btn btn-primary btn-sm" type="button" data-budget="${w.id}" ${!p.possible ? 'disabled' : ''}>设为每日预算</button>
          <button class="btn btn-sm" type="button" data-edit="${w.id}">编辑</button>
          <button class="btn btn-sm" type="button" data-del="${w.id}">删除</button>
        </div>
      </section>`;
    }).join('')}

    <div class="empty tiny" style="padding:0">月数 = 价格 ÷（月收入 − 固定开销），向上取整；每天可花 =（可存 − 每月需存）÷ 30。</div>
  `;

  el.querySelector('#addWish')?.addEventListener('click', () => openWishSheet(ctx, null, wishes[0]));
  el.querySelectorAll('[data-edit]').forEach((b) => {
    b.addEventListener('click', () => {
      const w = wishes.find((x) => x.id === b.dataset.edit);
      if (w) openWishSheet(ctx, w, null);
    });
  });
  el.querySelectorAll('[data-del]').forEach((b) => {
    b.addEventListener('click', async () => {
      const w = wishes.find((x) => x.id === b.dataset.del);
      if (!w) return;
      const ok = await modal({ title: `删掉「${w.name}」？`, text: '目标和测算都会一起删掉。', ok: '删除', cancel: '再想想', danger: true });
      if (!ok) return;
      await deleteRecord(w.id);
      toast('已删除');
      ctx.refresh();
    });
  });
  el.querySelectorAll('[data-budget]').forEach((b) => {
    b.addEventListener('click', async () => {
      const w = wishes.find((x) => x.id === b.dataset.budget);
      if (!w) return;
      const p = wishPlan({ price: w.price, income: w.monthlyIncome, fixed: w.monthlyFixed });
      if (!p.possible) { toast('先填好收入和开销'); return; }
      const daily = Math.max(0, Math.round(p.daily));
      await ctx.saveSettings({ dailyBudget: daily });
      toast(`每日预算已设为 ${money(daily)}`, 'good');
      ctx.refresh();
    });
  });
}

function openWishSheet(ctx, existing, latest) {
  const isEdit = !!existing;
  const base = existing || latest || { name: '', price: '', monthlyIncome: '', monthlyFixed: '' };
  const sheet = openSheet({
    title: isEdit ? '编辑心愿' : '加一个想要的东西',
    body: `
      <div class="field">
        <label>想要什么</label>
        <input class="input" id="wName" maxlength="30" placeholder="比如：富士相机 / 去一次北海道" value="${esc(base.name)}">
      </div>
      <div class="field">
        <label>要多少钱</label>
        <input class="input" id="wPrice" type="number" inputmode="decimal" min="0" placeholder="6000" value="${base.price ?? ''}">
      </div>
      <div class="field-row">
        <div class="field">
          <label>每月收入</label>
          <input class="input" id="wIncome" type="number" inputmode="decimal" min="0" placeholder="8000" value="${base.monthlyIncome ?? ''}">
        </div>
        <div class="field">
          <label>每月固定开销</label>
          <input class="input" id="wFixed" type="number" inputmode="decimal" min="0" placeholder="4000" value="${base.monthlyFixed ?? ''}">
        </div>
      </div>
      <div class="card" style="box-shadow:none;background:var(--surface-2);padding:13px 15px">
        <div class="between"><span class="small muted">算下来</span><span class="small" style="font-weight:700;color:var(--pink)" id="wPreview">—</span></div>
        <div class="hint mt4" id="wPreview2">填完自动算</div>
      </div>
    `,
    footer: `<button class="btn btn-primary btn-block" type="button" id="saveWish">${isEdit ? '保存' : '加进来'}</button>`,
    onMount({ body, foot, close }) {
      const nameEl = body.querySelector('#wName');
      const priceEl = body.querySelector('#wPrice');
      const incomeEl = body.querySelector('#wIncome');
      const fixedEl = body.querySelector('#wFixed');
      const prev = body.querySelector('#wPreview');
      const prev2 = body.querySelector('#wPreview2');

      function update() {
        const p = wishPlan({
          price: Number(priceEl.value) || 0,
          income: Number(incomeEl.value) || 0,
          fixed: Number(fixedEl.value) || 0,
        });
        if (!p.possible) {
          prev.textContent = '算不出来';
          prev2.textContent = '月收入 − 固定开销 要大于 0';
        } else if (!Number(priceEl.value)) {
          prev.textContent = '—';
          prev2.textContent = '填个价格就能算';
        } else {
          prev.textContent = `${p.months} 个月`;
          prev2.textContent = `每月要存 ${money(p.monthlySave)}，每天还能花 ${money(p.daily)}`;
        }
      }
      [priceEl, incomeEl, fixedEl].forEach((x) => x.addEventListener('input', update));
      update();

      foot.querySelector('#saveWish').addEventListener('click', async () => {
        const name = (nameEl.value || '').trim();
        const price = Number(priceEl.value) || 0;
        if (!name) { toast('先写想要什么'); nameEl.focus(); return; }
        if (price <= 0) { toast('价格要大于 0'); priceEl.focus(); return; }
        await putRecord({
          id: existing ? existing.id : `wish-${uid()}`,
          type: 'wish',
          name,
          price,
          monthlyIncome: Number(incomeEl.value) || 0,
          monthlyFixed: Number(fixedEl.value) || 0,
          createdAt: existing ? existing.createdAt : Date.now(),
          updatedAt: Date.now(),
        });
        close();
        toast(isEdit ? '已保存' : '加进来了', 'good');
        ctx.refresh();
      });
    },
  });
  return sheet;
}
