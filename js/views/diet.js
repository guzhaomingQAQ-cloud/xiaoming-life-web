/* 饮食：三餐记录、食物库、拍照留存、豆包粘贴拆条 */
import {
  byTypeDate, putRecord, putRecords, deleteRecord, getPhoto, putPhoto, deletePhoto,
} from '../db.js';
import { FOODS } from '../data.js';
import { parseDoubao, enrichParsed, dietScore } from '../logic.js';
import {
  todayStr, addDaysStr, formatDateCN, weekdayCN, friendlyDay, money, esc, svg,
  toast, openSheet, compressImage, shareFile, downloadBlob, uid, num, clamp,
} from '../util.js';

const MEALS = [
  { key: 'breakfast', label: '早餐' },
  { key: 'lunch', label: '午餐' },
  { key: 'dinner', label: '晚餐' },
  { key: 'snack', label: '加餐' },
];
const MEAL_LABEL = Object.fromEntries(MEALS.map((m) => [m.key, m.label]));

let viewDate = todayStr();
let objectUrls = [];

function releaseUrls() {
  objectUrls.forEach((u) => { try { URL.revokeObjectURL(u); } catch { /* ignore */ } });
  objectUrls = [];
}
function defaultMeal() {
  const h = new Date().getHours();
  if (h < 10) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 21) return 'dinner';
  return 'snack';
}

function mealRecord({ date, meal, name, grams, kcal, tags, photoId, source }) {
  return {
    id: `meal-${uid()}`,
    type: 'meal',
    date,
    mealType: meal,
    name,
    grams: grams ? Number(grams) : null,
    kcal: Math.max(0, Math.round(Number(kcal) || 0)),
    tags: tags || [],
    photoId: photoId || null,
    source: source || 'manual',
    createdAt: Date.now(),
  };
}

export async function render(el, ctx) {
  const today = ctx.today;
  if (!viewDate || viewDate > today) viewDate = today;
  const date = viewDate;
  const meals = await byTypeDate('meal', date);
  const target = Number(ctx.settings.calorieTarget) || 2000;
  const score = dietScore(meals, target);
  const total = Math.round(score.total);

  releaseUrls();
  const photoUrls = {};
  for (const m of meals) {
    if (m.photoId && !photoUrls[m.photoId]) {
      const p = await getPhoto(m.photoId);
      if (p && p.blob) {
        const u = URL.createObjectURL(p.blob);
        objectUrls.push(u);
        photoUrls[m.photoId] = u;
      }
    }
  }

  const byMeal = Object.fromEntries(MEALS.map((m) => [m.key, []]));
  meals.forEach((m) => { (byMeal[m.mealType] || byMeal.snack).push(m); });
  MEALS.forEach((m) => byMeal[m.key].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)));
  const mealKcal = (k) => Math.round(byMeal[k].reduce((s, m) => s + (Number(m.kcal) || 0), 0));
  const remaining = target - total;

  el.innerHTML = `
    <div class="datenav">
      <button class="icon-btn" type="button" data-day="-1" aria-label="前一天">${svg('left')}</button>
      <button class="label" type="button" data-day="today" style="border:0;background:transparent;font-family:inherit;color:inherit">
        ${formatDateCN(date)} 周${weekdayCN(date)}
        <small>${friendlyDay(date)}</small>
      </button>
      <button class="icon-btn" type="button" data-day="1" aria-label="后一天" ${date >= today ? 'disabled style="opacity:.3"' : ''}>${svg('right')}</button>
    </div>

    <section class="card kcal-card">
      <div class="kcal-line">
        <div>
          <div class="kcal-big">${total}<small>千卡</small></div>
          <div class="hint" style="margin-top:4px">目标 ${target} 千卡</div>
        </div>
        <div class="kcal-side">
          <b>${remaining >= 0 ? `还剩 ${remaining}` : `超了 ${Math.abs(remaining)}`}<span style="font-size:10px;font-weight:600;color:var(--muted);margin-left:2px">千卡</span></b>
        </div>
      </div>
      <div class="progress ${total > target ? 'amber' : ''}"><i style="width:${clamp((total / target) * 100, 0, 100)}%"></i></div>
      <div class="between small muted">
        <span>早 ${mealKcal('breakfast')} · 午 ${mealKcal('lunch')} · 晚 ${mealKcal('dinner')} · 加 ${mealKcal('snack')}</span>
        <span>${meals.length} 条</span>
      </div>
      <button class="btn btn-primary btn-block mt4" type="button" id="quickAdd">${svg('plus')}记一笔饮食</button>
    </section>

    ${meals.length === 0 ? `<div class="empty"><div class="big">🍚</div>${friendlyDay(date)}还没记饮食<br>可以搜食物，也可以拍照丢给豆包</div>` : ''}

    ${MEALS.map((m) => `
      <section class="card" style="padding:12px 16px 6px">
        <div class="meal-head">
          <div class="meal-name"><span class="meal-dot" style="background:${m.key === 'snack' ? 'var(--amber)' : 'var(--accent)'}"></span>${m.label}
            <span class="meal-kcal">${mealKcal(m.key)} 千卡</span>
          </div>
          <button class="meal-add" type="button" data-add-meal="${m.key}" aria-label="添加${m.label}">${svg('plus')}</button>
        </div>
        ${byMeal[m.key].length ? byMeal[m.key].map((item) => `
          <div class="food-row">
            <span class="food-thumb">${photoUrls[item.photoId] ? `<img src="${photoUrls[item.photoId]}" alt="">` : svg('bowl')}</span>
            <div class="food-main">
              <div class="food-name">${esc(item.name)}</div>
              <div class="food-meta">${item.grams ? `${num(item.grams)} 克 · ` : ''}${item.source === 'doubao' ? '豆包' : item.source === 'manual' ? '手动' : '食物库'}</div>
            </div>
            <div class="food-kcal">${Math.round(Number(item.kcal) || 0)}</div>
            <button class="food-del" type="button" data-del="${item.id}" aria-label="删除">${svg('x')}</button>
          </div>`).join('') : `<div class="hint" style="padding:2px 2px 10px">还没记${m.label}</div>`}
      </section>`).join('')}

    <div class="empty tiny" style="padding:2px 0 4px">拍照不会自动识别，用豆包看完把回答粘回来就行</div>
  `;

  el.querySelectorAll('[data-day]').forEach((b) => {
    b.addEventListener('click', () => {
      const v = b.dataset.day;
      if (v === 'today') viewDate = today;
      else viewDate = addDaysStr(viewDate, Number(v));
      if (viewDate > today) viewDate = today;
      ctx.refresh();
    });
  });

  el.querySelectorAll('[data-add-meal]').forEach((b) => {
    b.addEventListener('click', () => openAddSheet(ctx, date, b.dataset.addMeal));
  });
  el.querySelector('#quickAdd')?.addEventListener('click', () => openAddSheet(ctx, date, defaultMeal()));

  el.querySelectorAll('[data-del]').forEach((b) => {
    b.addEventListener('click', async () => {
      const item = meals.find((m) => m.id === b.dataset.del);
      if (!item) return;
      await deleteRecord(item.id);
      if (item.photoId) await deletePhoto(item.photoId);
      ctx.refresh();
    });
  });
}

/* ---------- 添加弹层 ---------- */
function openAddSheet(ctx, date, initialMeal) {
  let meal = initialMeal || defaultMeal();
  let tab = 'lib';
  let selectedFood = null;
  let parsed = [];
  let photoBlob = null;
  let photoUrl = null;
  let gramEdited = false;

  const sheet = openSheet({
    title: `记饮食 · ${formatDateCN(date)}`,
    body: `
      <div class="seg" id="tabs">
        <button type="button" data-tab="lib" class="active">食物库</button>
        <button type="button" data-tab="doubao">豆包粘贴</button>
        <button type="button" data-tab="manual">手动</button>
      </div>
      <div class="field">
        <label>记到哪一餐</label>
        <div class="chips" id="mealChips">
          ${MEALS.map((m) => `<button type="button" class="chip ${m.key === meal ? 'active' : ''}" data-meal="${m.key}">${m.label}</button>`).join('')}
        </div>
      </div>

      <div data-panel="lib">
        <div class="field">
          <label>搜食物</label>
          <input class="input" id="foodSearch" placeholder="米饭、鸡腿、奶茶、番茄炒蛋…" autocomplete="off">
        </div>
        <div id="foodForm" class="hidden" style="display:flex;flex-direction:column;gap:10px;padding:10px 12px;background:var(--surface-2);border-radius:14px">
          <div class="between"><b id="selName"></b><span class="small" style="color:var(--accent-2);font-weight:700" id="selKcal"></span></div>
          <div class="field-row">
            <div class="field"><label>份量（克）</label><input class="input" id="grams" type="number" inputmode="decimal" step="1" min="1"></div>
            <div class="field"><label>热量（千卡）</label><input class="input" id="kcalInput" type="number" inputmode="decimal" step="1" min="0"></div>
          </div>
          <div class="hint" id="selHint"></div>
        </div>
        <div class="food-list" id="foodList"></div>
      </div>

      <div data-panel="doubao" class="hidden">
        <div class="card" style="box-shadow:none;background:var(--surface-2);padding:12px">
          <div class="between" style="margin-bottom:8px">
            <b style="font-size:13px">① 拍照给豆包</b>
            <span class="tiny muted">可选</span>
          </div>
          <div class="photo-row">
            <img id="photoPreview" class="photo-preview hidden" alt="">
            <div class="photo-actions">
              <button class="btn btn-soft btn-sm" type="button" id="pickPhoto">${svg('camera')}拍照 / 选图</button>
              <button class="btn btn-sm" type="button" id="sharePhoto" disabled>${svg('share')}分享给豆包</button>
            </div>
          </div>
          <input type="file" id="photoFile" accept="image/*" capture="environment" class="hidden">
        </div>
        <div class="card" style="box-shadow:none;background:var(--surface-2);padding:12px">
          <b style="font-size:13px">② 把豆包的回答粘回来</b>
          <textarea class="input mt8" id="doubaoText" placeholder="例如：&#10;番茄炒蛋 350 千卡&#10;米饭 200 克 232 千卡&#10;一杯奶茶 450 大卡"></textarea>
          <button class="btn btn-primary btn-block mt8" type="button" id="parseBtn">${svg('spark')}解析成条目</button>
          <div class="parse-list mt8" id="parseList"></div>
        </div>
        <div class="hint">没有自动识别，这样已经能省掉大部分打字；豆包本身需要联网。</div>
      </div>

      <div data-panel="manual" class="hidden">
        <div class="field"><label>吃了什么</label><input class="input" id="mName" placeholder="例如：妈妈做的红烧肉" maxlength="30"></div>
        <div class="field-row">
          <div class="field"><label>份量（克，可不填）</label><input class="input" id="mGrams" type="number" inputmode="decimal" min="0"></div>
          <div class="field"><label>热量（千卡）</label><input class="input" id="mKcal" type="number" inputmode="decimal" min="0"></div>
        </div>
        <div class="hint">热量拿不准就写个大概，健康分看的是整体。</div>
      </div>
    `,
    footer: `<button class="btn btn-primary btn-block" type="button" id="addBtn" disabled>加入</button>`,
    onMount({ foot, body, close }) {
      const $ = (s) => body.querySelector(s);
      const addBtn = foot.querySelector('#addBtn');
      const tabs = $('#tabs');
      const panels = body.querySelectorAll('[data-panel]');
      const foodList = $('#foodList');
      const foodForm = $('#foodForm');
      const search = $('#foodSearch');
      const gramsEl = $('#grams');
      const kcalEl = $('#kcalInput');
      const selName = $('#selName');
      const selKcal = $('#selKcal');
      const selHint = $('#selHint');

      function activeTab() { return tab; }
      function updateAddBtn() {
        if (tab === 'lib') {
          addBtn.disabled = !selectedFood;
          addBtn.textContent = selectedFood ? `加入 · ${Math.round(Number(kcalEl.value) || 0)} 千卡` : '先选一个食物';
        } else if (tab === 'doubao') {
          const ok = parsed.filter((p) => p.name).length;
          addBtn.disabled = ok === 0;
          addBtn.textContent = ok ? `全部加入（${ok} 条）` : '先解析豆包回答';
        } else {
          const ok = (body.querySelector('#mName').value || '').trim() && Number(body.querySelector('#mKcal').value) > 0;
          addBtn.disabled = !ok;
          addBtn.textContent = ok ? '加入' : '填一下吃了什么和热量';
        }
      }

      function setMeal(key) {
        meal = key;
        body.querySelectorAll('[data-meal]').forEach((b) => b.classList.toggle('active', b.dataset.meal === key));
      }
      body.querySelectorAll('[data-meal]').forEach((b) => {
        b.addEventListener('click', () => setMeal(b.dataset.meal));
      });

      tabs.querySelectorAll('[data-tab]').forEach((b) => {
        b.addEventListener('click', () => {
          tab = b.dataset.tab;
          tabs.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('active', x === b));
          panels.forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== tab));
          updateAddBtn();
        });
      });

      /* 食物库 */
      function renderFoods() {
        const q = (search.value || '').trim();
        const list = (q ? FOODS.filter((f) => f.n.includes(q) || f.t.some((t) => t.includes(q))) : FOODS).slice(0, 40);
        foodList.innerHTML = list.length ? list.map((f) => `
          <button type="button" class="food-opt ${selectedFood && selectedFood.n === f.n ? 'active' : ''}" data-food="${esc(f.n)}">
            <span><span class="nm">${esc(f.n)}</span><span class="sub">${esc(f.s.l)}约 ${f.s.g} 克 · ${f.t.join(' / ') || '普通'}</span></span>
            <span class="kc">${f.k} /100g</span>
          </button>`).join('') : `<div class="empty" style="padding:18px">没搜到，换「手动」自己填</div>`;
      }

      function selectFood(f) {
        selectedFood = f;
        foodForm.classList.remove('hidden');
        selName.textContent = f.n;
        gramsEl.value = f.s.g;
        kcalEl.value = Math.round((f.k * f.s.g) / 100);
        gramEdited = false;
        updateSelKcal();
        renderFoods();
        updateAddBtn();
      }

      function updateSelKcal() {
        if (!selectedFood) return;
        const g = Number(gramsEl.value) || 0;
        const k = Math.round((selectedFood.k * g) / 100);
        selKcal.textContent = `${k} 千卡`;
        selHint.textContent = `${selectedFood.s.l}约 ${selectedFood.s.g} 克，按 ${selectedFood.k} 千卡/100g 估算`;
        if (!gramEdited) kcalEl.value = k;
        updateAddBtn();
      }

      search.addEventListener('input', renderFoods);
      foodList.addEventListener('click', (e) => {
        const b = e.target.closest('[data-food]');
        if (!b) return;
        const f = FOODS.find((x) => x.n === b.dataset.food);
        if (f) selectFood(f);
      });
      gramsEl.addEventListener('input', () => {
        gramEdited = true;
        updateSelKcal();
      });
      kcalEl.addEventListener('input', updateAddBtn);

      /* 豆包 */
      const photoFile = $('#photoFile');
      const preview = $('#photoPreview');
      const shareBtn = $('#sharePhoto');
      $('#pickPhoto').addEventListener('click', () => photoFile.click());
      photoFile.addEventListener('change', async () => {
        const f = photoFile.files && photoFile.files[0];
        if (!f) return;
        toast('正在压一下图片…');
        photoBlob = await compressImage(f, 1100, 0.75);
        if (photoUrl) URL.revokeObjectURL(photoUrl);
        photoUrl = URL.createObjectURL(photoBlob);
        preview.src = photoUrl;
        preview.classList.remove('hidden');
        shareBtn.disabled = false;
      });
      shareBtn.addEventListener('click', async () => {
        if (!photoBlob) return;
        const ok = await shareFile(photoBlob, 'meal.jpg', '帮我看看这顿吃了什么、大概多少千卡');
        if (!ok) {
          downloadBlob(photoBlob, 'meal.jpg');
          toast('已保存图片；去豆包选这张图，把回答粘回来', 'good');
        } else {
          toast('去豆包里识别，回来把回答粘下面');
        }
      });

      const parseBtn = $('#parseBtn');
      const parseList = $('#parseList');
      parseBtn.addEventListener('click', () => {
        const text = $('#doubaoText').value || '';
        if (!text.trim()) { toast('先把豆包的回答粘贴进来'); return; }
        parsed = enrichParsed(parseDoubao(text), FOODS);
        if (!parsed.length) { toast('没解析出条目，换个格式再试，或用手动'); return; }
        renderParsed();
        updateAddBtn();
      });

      function renderParsed() {
        parseList.innerHTML = parsed.map((p, i) => `
          <div class="parse-item">
            <span class="nm">${esc(p.name)}${p.grams ? `<span class="tiny muted"> ${num(p.grams)}g</span>` : ''}</span>
            <input type="number" inputmode="decimal" min="0" value="${p.kcal || 0}" data-pk="${i}" aria-label="热量">
            <span class="tiny muted">千卡</span>
          </div>`).join('');
        parseList.querySelectorAll('[data-pk]').forEach((inp) => {
          inp.addEventListener('input', () => {
            const i = Number(inp.dataset.pk);
            parsed[i].kcal = Math.max(0, Number(inp.value) || 0);
          });
        });
      }

      /* 手动 */
      const mName = $('#mName');
      const mGrams = $('#mGrams');
      const mKcal = $('#mKcal');
      [mName, mKcal].forEach((x) => x.addEventListener('input', updateAddBtn));

      /* 加入 */
      addBtn.addEventListener('click', async () => {
        addBtn.disabled = true;
        try {
          if (tab === 'lib') {
            if (!selectedFood) return;
            const rec = mealRecord({
              date, meal, name: selectedFood.n,
              grams: Number(gramsEl.value) || null,
              kcal: Number(kcalEl.value) || 0,
              tags: selectedFood.t, source: 'library',
            });
            await putRecord(rec);
            toast('已加入', 'good');
          } else if (tab === 'doubao') {
            if (!parsed.length) return;
            let photoId = null;
            if (photoBlob) {
              photoId = `ph-${uid()}`;
              await putPhoto(photoId, photoBlob);
            }
            const recs = parsed.map((p, i) => mealRecord({
              date, meal, name: p.name, grams: p.grams, kcal: p.kcal,
              tags: p.tags, photoId: i === 0 ? photoId : null, source: 'doubao',
            }));
            await putRecords(recs);
            toast(`已加入 ${recs.length} 条`, 'good');
          } else {
            const name = (mName.value || '').trim();
            const k = Number(mKcal.value) || 0;
            if (!name || k <= 0) return;
            await putRecord(mealRecord({
              date, meal, name, grams: Number(mGrams.value) || null,
              kcal: k, tags: [], source: 'manual',
            }));
            toast('已加入', 'good');
          }
          close();
          ctx.refresh();
        } catch (e) {
          console.error(e);
          toast('保存失败，再试一次', 'warn');
          addBtn.disabled = false;
        }
      });

      renderFoods();
      updateAddBtn();
      // 打开时如果默认在豆包页，自动聚焦文本
      if (tab === 'doubao') setTimeout(() => $('#doubaoText').focus(), 350);
    },
  });

  // 清理预览 URL
  const origClose = sheet.close;
  sheet.close = () => {
    if (photoUrl) { try { URL.revokeObjectURL(photoUrl); } catch { /* ignore */ } }
    origClose();
  };
}
