/* 收支：快速记账、商家自动归类、每日预算、月度汇总 */
import { byTypeMonth, byTypeDate, putRecord, deleteRecord } from '../db.js';
import {
  EXPENSE_CATEGORIES, INCOME_CATEGORIES, categoryEmoji,
} from '../data.js';
import { categorize, monthTotals, budgetInfo } from '../logic.js';
import {
  todayStr, monthStr, monthLabel, addMonthsStr,
  friendlyDay, weekdayCN, money, esc, svg, toast, openSheet, modal, clamp, uid, timeLabel,
} from '../util.js';

let viewMonth = monthStr();

function catList(kind) {
  return kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
}

async function todaySpent(today) {
  const list = await byTypeDate('transaction', today);
  return list.filter((t) => t.kind !== 'income').reduce((s, t) => s + (Number(t.amount) || 0), 0);
}

export async function render(el, ctx) {
  const nowMonth = monthStr();
  if (viewMonth > nowMonth) viewMonth = nowMonth;
  const month = viewMonth;
  const today = ctx.today;
  const budget = Number(ctx.settings.dailyBudget) || 0;
  const txs = await byTypeMonth('transaction', month);
  const totals = monthTotals(txs);

  const todayTx = month === nowMonth ? txs.filter((t) => t.date === today) : [];
  const spentToday = todayTx.filter((t) => t.kind !== 'income').reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const bInfo = budgetInfo(spentToday, budget);

  const groups = new Map();
  txs.slice()
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0))
    .forEach((t) => {
      if (!groups.has(t.date)) groups.set(t.date, []);
      groups.get(t.date).push(t);
    });

  const catRows = totals.categories.slice(0, 5);
  const maxCat = catRows.length ? catRows[0].amount : 1;

  el.innerHTML = `
    <section class="card">
      <div class="between">
        <span class="small muted">今日已花</span>
        <button type="button" class="pill ${bInfo.over ? 'accent' : ''}" data-go="settings">预算 ${budget > 0 ? money(budget) : '未设置'}</button>
      </div>
      <div class="budget-num mt4">${money(spentToday)}</div>
      <div class="progress ${bInfo.over ? 'amber' : ''} mt8"><i style="width:${clamp(bInfo.ratio * 100, 0, 100)}%"></i></div>
      <div class="between small muted mt4">
        <span>${budget > 0 ? (bInfo.over ? `超了 ${money(spentToday - budget)}` : `还剩 ${money(budget - spentToday)}`) : '设个每日预算，超了会提醒你'}</span>
        <span>今天 ${todayTx.length} 笔</span>
      </div>
      <button class="btn btn-primary btn-block mt12" type="button" id="addTx">${svg('plus')}记一笔</button>
    </section>

    <section class="card">
      <div class="card-head">
        <div class="card-title">${svg('calendar')}${monthLabel(month)}</div>
        <div class="row" style="gap:2px">
          <button class="icon-btn" type="button" data-month="-1" aria-label="上个月">${svg('left')}</button>
          <button class="icon-btn" type="button" data-month="1" aria-label="下个月" ${month >= nowMonth ? 'disabled style="opacity:.3"' : ''}>${svg('right')}</button>
        </div>
      </div>
      <div class="mini-stats">
        <div class="mini-stat"><b>${money(totals.expense)}</b><span>支出</span></div>
        <div class="mini-stat"><b>${money(totals.income)}</b><span>收入</span></div>
        <div class="mini-stat"><b style="color:${totals.balance >= 0 ? 'var(--green)' : 'var(--red)'}">${money(totals.balance)}</b><span>结余</span></div>
      </div>
      ${catRows.length ? `<div class="mt12">
        ${catRows.map((c) => `<div class="cat-row">
          <span>${categoryEmoji(c.name)} ${esc(c.name)}</span>
          <span class="cat-bar"><i style="width:${clamp((c.amount / maxCat) * 100, 2, 100)}%"></i></span>
          <span class="cat-amt">${money(c.amount)}</span>
        </div>`).join('')}
      </div>` : ''}
    </section>

    ${groups.size === 0 ? `<div class="empty"><div class="big">🧾</div>这个月还没有账<br>记下第一笔，钱花在哪就清楚了</div>` : ''}

    ${[...groups.entries()].map(([date, list]) => {
      const dayExpense = list.filter((t) => t.kind !== 'income').reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const dayIncome = list.filter((t) => t.kind === 'income').reduce((s, t) => s + (Number(t.amount) || 0), 0);
      return `<section class="card" style="padding:14px 16px 6px">
        <div class="between" style="margin-bottom:2px">
          <div class="card-title" style="font-size:13px">${friendlyDay(date)} <span class="muted" style="font-weight:500;font-size:11px">周${weekdayCN(date)}</span></div>
          <span class="tiny muted">${dayExpense ? `花 ${money(dayExpense)}` : ''}${dayExpense && dayIncome ? ' · ' : ''}${dayIncome ? `收 ${money(dayIncome)}` : ''}</span>
        </div>
        ${list.map((t) => `<button type="button" class="tx-row" data-tx="${t.id}" style="width:100%;border-left:0;border-right:0;border-top:0;background:transparent;text-align:left;font-family:inherit">
          <span class="tx-ic">${categoryEmoji(t.category)}</span>
          <span class="tx-main">
            <span class="tx-name">${esc(t.merchant || t.category || '未填商家')}</span>
            <span class="tx-meta">${esc(t.category || '其他')}${t.note ? ` · ${esc(t.note)}` : ''} · ${timeLabel(t.createdAt)}</span>
          </span>
          <span class="tx-amt ${t.kind === 'income' ? 'income' : ''}">${t.kind === 'income' ? '+' : '-'}${money(t.amount)}</span>
        </button>`).join('')}
      </section>`;
    }).join('')}
  `;

  el.querySelector('#addTx')?.addEventListener('click', () => openTxSheet(ctx, null, month));
  el.querySelectorAll('[data-tx]').forEach((b) => {
    b.addEventListener('click', () => {
      const t = txs.find((x) => x.id === b.dataset.tx);
      if (t) openTxSheet(ctx, t, month);
    });
  });
  el.querySelectorAll('[data-month]').forEach((b) => {
    b.addEventListener('click', () => {
      viewMonth = addMonthsStr(viewMonth, Number(b.dataset.month));
      if (viewMonth > monthStr()) viewMonth = monthStr();
      ctx.refresh();
    });
  });
  el.querySelector('[data-go]')?.addEventListener('click', () => ctx.navigate('settings'));
}

/* ---------- 记账弹层 ---------- */
function openTxSheet(ctx, existing, month) {
  const isEdit = !!existing;
  const today = todayStr();
  let kind = existing ? existing.kind : 'expense';
  let category = existing ? existing.category : '其他';
  let categoryTouched = isEdit;
  let date = existing ? existing.date : (month === monthStr() ? today : `${month}-01`);

  const defaultAmount = existing ? String(existing.amount) : '';
  const defaultMerchant = existing ? (existing.merchant || '') : '';
  const defaultNote = existing ? (existing.note || '') : '';

  return openSheet({
    title: isEdit ? '编辑这笔账' : '记一笔',
    body: `
      <div class="seg" id="kindSeg">
        <button type="button" data-kind="expense" class="${kind === 'expense' ? 'active' : ''}">支出</button>
        <button type="button" data-kind="income" class="${kind === 'income' ? 'active' : ''}">收入</button>
      </div>
      <div class="amount-wrap">
        <input class="amount-input" id="amount" type="text" inputmode="decimal" placeholder="¥ 0.00" value="${esc(defaultAmount)}" autocomplete="off">
      </div>
      <div class="field">
        <label>商家 / 来源</label>
        <input class="input" id="merchant" maxlength="30" placeholder="${kind === 'income' ? '工资、兼职、红包…' : '美团、地铁、淘宝…'}" value="${esc(defaultMerchant)}" autocomplete="off">
      </div>
      <div class="field">
        <label>分类</label>
        <div class="chips" id="catChips"></div>
      </div>
      <div class="field">
        <label>备注（可不填）</label>
        <input class="input" id="note" maxlength="40" placeholder="买了什么" value="${esc(defaultNote)}" autocomplete="off">
      </div>
      <div class="field">
        <label>日期</label>
        <input class="input" id="date" type="date" value="${date}" max="${today}">
      </div>
      <div class="hint">填了商家会自动归类，点分类可以自己改。</div>
    `,
    footer: `${isEdit ? '<button class="btn btn-danger" type="button" id="delBtn">删除</button>' : ''}
      <button class="btn btn-primary" type="button" id="saveBtn">${isEdit ? '保存' : '记下'}</button>`,
    onMount({ body, foot, close }) {
      const $ = (s) => body.querySelector(s);
      const amountEl = $('#amount');
      const merchantEl = $('#merchant');
      const noteEl = $('#note');
      const dateEl = $('#date');
      const catChips = $('#catChips');

      function renderCats() {
        const list = catList(kind);
        if (!list.some((c) => c.name === category)) category = '其他';
        catChips.innerHTML = list.map((c) => `<button type="button" class="chip ${c.name === category ? 'active' : ''}" data-cat="${esc(c.name)}">${c.emoji} ${esc(c.name)}</button>`).join('');
        catChips.querySelectorAll('[data-cat]').forEach((b) => {
          b.addEventListener('click', () => {
            category = b.dataset.cat;
            categoryTouched = true;
            renderCats();
          });
        });
      }

      body.querySelectorAll('[data-kind]').forEach((b) => {
        b.addEventListener('click', () => {
          kind = b.dataset.kind;
          body.querySelectorAll('[data-kind]').forEach((x) => x.classList.toggle('active', x === b));
          categoryTouched = false;
          category = categorize(merchantEl.value, kind);
          renderCats();
          merchantEl.placeholder = kind === 'income' ? '工资、兼职、红包…' : '美团、地铁、淘宝…';
        });
      });

      merchantEl.addEventListener('input', () => {
        if (!categoryTouched) {
          category = categorize(merchantEl.value, kind);
          renderCats();
        }
      });

      renderCats();
      setTimeout(() => amountEl.focus(), 320);

      foot.querySelector('#saveBtn').addEventListener('click', async () => {
        const amount = Math.round((Number(String(amountEl.value).replace(/[^\d.]/g, '')) || 0) * 100) / 100;
        if (!(amount > 0)) { toast('金额要大于 0'); amountEl.focus(); return; }
        const d = dateEl.value || today;
        if (d > today) { toast('日期不能是未来'); return; }

        const prevToday = await todaySpent(ctx.today);
        const rec = {
          id: existing ? existing.id : `tx-${uid()}`,
          type: 'transaction',
          kind,
          amount,
          merchant: (merchantEl.value || '').trim(),
          category,
          note: (noteEl.value || '').trim(),
          date: d,
          createdAt: existing ? existing.createdAt : Date.now(),
          updatedAt: Date.now(),
        };
        await putRecord(rec);
        close();
        toast(isEdit ? '已保存' : (kind === 'income' ? '钱到账了' : '记下了'), 'good');
        ctx.refresh();

        if (!isEdit && kind === 'expense' && d === ctx.today) {
          const budget = Number(ctx.settings.dailyBudget) || 0;
          const next = prevToday + amount;
          if (budget > 0 && prevToday <= budget && next > budget) {
            setTimeout(async () => {
              await modal({
                title: '今天超预算了',
                text: `今天已花 ${money(next)}，比预算 ${money(budget)} 多了 ${money(next - budget)}。后面省着点，或者把预算调一调。`,
                ok: '知道了',
                danger: true,
                hideCancel: true,
              });
            }, 280);
          } else if (budget > 0 && next > budget) {
            toast(`又超预算了，今天共 ${money(next)}`, 'warn');
          }
        }
      });

      foot.querySelector('#delBtn')?.addEventListener('click', async () => {
        const ok = await modal({ title: '删掉这笔账？', text: '删了就找不回来了。', ok: '删除', cancel: '再想想', danger: true });
        if (!ok) return;
        await deleteRecord(existing.id);
        close();
        toast('已删除');
        ctx.refresh();
      });
    },
  });
}
