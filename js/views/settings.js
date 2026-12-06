/* 设置：目标、预算、提醒说明、备份、安装、关于 */
import { exportData, importData, clearAll, counts } from '../db.js';
import {
  esc, svg, toast, modal, downloadText, readFileText,
  todayStr, isIOS, isStandalone, compressImage, blobToDataURL,
} from '../util.js';
import { riderSVG } from '../mascot.js';

export async function render(el, ctx) {
  const s = ctx.settings;
  const c = await counts();
  const standalone = isStandalone();

  el.innerHTML = `
    <div class="section-title">骑士形象</div>
    <section class="card setting-card">
      <div class="setting-row" style="display:block">
        <div class="wx-mascot-preview">
          ${s.mascotDataUrl ? `<img class="rider-img" src="${s.mascotDataUrl}" alt="骑士小伙伴">` : riderSVG('happy')}
        </div>
        <div class="row mt8" style="gap:8px;justify-content:center">
          <button class="btn btn-sm" type="button" id="uploadMascot">上传自己的图</button>
          ${s.mascotDataUrl ? '<button class="btn btn-sm" type="button" id="resetMascot">恢复默认</button>' : ''}
        </div>
        <div class="hint center mt4">只在本地，不上传</div>
        <input type="file" id="mascotFile" accept="image/*" class="hidden">
      </div>
    </section>

    <div class="section-title">身体与目标</div>
    <section class="card setting-card">
      <div class="setting-row">
        <div class="txt">每日热量目标<div class="desc">用来判断今天吃得够不够、超没超</div></div>
        <input class="input setting-input" id="calTarget" type="number" inputmode="numeric" min="800" max="5000" value="${Number(s.calorieTarget) || 2000}">
      </div>
      <div class="setting-row">
        <div class="txt">体重<div class="desc">算运动消耗用，单位 kg</div></div>
        <input class="input setting-input" id="weight" type="number" inputmode="decimal" min="30" max="200" step="0.1" value="${Number(s.weight) || 65}">
      </div>
    </section>

    <div class="section-title">钱</div>
    <section class="card setting-card">
      <div class="setting-row">
        <div class="txt">每日预算<div class="desc">当天总支出上限，0 点重置；心愿页可以一键设置</div></div>
        <input class="input setting-input" id="dailyBudget" type="number" inputmode="decimal" min="0" step="1" value="${Number(s.dailyBudget) || 0}">
      </div>
    </section>

    <div class="section-title">提醒</div>
    <section class="card setting-card">
      <div class="setting-row" style="display:block">
        <div class="txt">22:00 运动提醒</div>
        <div class="desc" style="margin-top:6px">
          iPhone 的网页 App 关掉后不能自己在后台弹通知，所以这一下要用系统「快捷指令」补：
        </div>
        <div class="ios-install mt8">
          1. 打开「快捷指令」→ 底部「自动化」→ 右上角「+」<br>
          2. 选「时间」→ 每天 22:00 → 选「立即运行」<br>
          3. 动作搜「显示通知」，文字写：<b>今天动了吗？打开「生活」记一下</b><br>
          4. 保存。到点它会提醒你，点主屏幕上的「生活」图标进来就行。
        </div>
        <div class="desc" style="margin-top:8px">快捷指令读不到 App 里的数据，所以已经记过运动也会照常提醒；进来后首页会显示今天状态，不会重复问。</div>
        <button class="btn btn-soft btn-block mt8" type="button" id="testCheckin">${svg('moon')}打开今晚打卡页看看</button>
      </div>
    </section>

    <div class="section-title">数据</div>
    <section class="card setting-card">
      <div class="setting-row">
        <div class="txt">本机数据<div class="desc">${c.records} 条记录 · ${c.photos} 张照片 · 只在这台设备</div></div>
        <span class="right strong">${c.records} 条</span>
      </div>
      <div class="setting-row" style="display:block">
        <div class="txt">导出备份</div>
        <div class="desc" style="margin-top:4px">换手机、误删、清缓存前，先导一份到「文件」里。</div>
        <div class="row mt8" style="gap:8px">
          <button class="btn btn-sm" style="flex:1" type="button" id="exportData">${svg('download')}导出记录</button>
          <button class="btn btn-sm" style="flex:1" type="button" id="exportAll">${svg('download')}连照片一起</button>
        </div>
      </div>
      <div class="setting-row" style="display:block">
        <div class="txt">导入备份</div>
        <div class="desc" style="margin-top:4px">会覆盖现在这台设备上的所有数据，导入前先确认。</div>
        <button class="btn btn-sm btn-block mt8" type="button" id="importBtn">${svg('upload')}选择备份文件</button>
        <input type="file" id="importFile" accept="application/json,.json" class="hidden">
      </div>
      <div class="setting-row" style="display:block">
        <div class="txt" style="color:var(--red)">清空数据</div>
        <div class="desc" style="margin-top:4px">记录、照片、设置全删，不能恢复。</div>
        <button class="btn btn-danger btn-sm btn-block mt8" type="button" id="clearBtn">清空这台设备上的数据</button>
      </div>
    </section>

    <div class="section-title">安装</div>
    <section class="card setting-card">
      <div class="setting-row" style="display:block">
        <div class="txt">${standalone ? '已经装到主屏幕了' : '装到 iPhone 主屏幕'}</div>
        ${standalone ? `<div class="desc" style="margin-top:4px">现在是从主屏幕打开的，数据会一直留在本机。</div>` : `
          <div class="ios-install mt8">
            ${isIOS() ? `1. 用 <b>Safari</b> 打开这个页面<br>
            2. 点底部分享按钮 ${svg('share')}<br>
            3. 选「添加到主屏幕」→「添加」` : `在 iPhone 上用 <b>Safari</b> 打开部署后的网址，再点分享 →「添加到主屏幕」。`}
          </div>`}
      </div>
    </section>

    <div class="section-title">关于</div>
    <section class="card setting-card">
      <div class="setting-row"><div class="txt">版本</div><span class="right">${esc(ctx.version)}</span></div>
      <div class="setting-row"><div class="txt">账号 / 联网</div><span class="right">不需要</span></div>
      <div class="setting-row" style="display:block">
        <div class="txt">更新缓存</div>
        <div class="desc" style="margin-top:4px">如果改了代码但页面还是旧的，点一下强制拿新版。</div>
        <button class="btn btn-sm btn-block mt8" type="button" id="refreshApp">${svg('refresh')}检查更新</button>
      </div>
    </section>

    <div class="empty tiny" style="padding:0 0 4px">数据不上传、不联网、不登录。手机丢了或清了 Safari 数据就真没了，记得备份。</div>
  `;

  const bindNum = (id, key, min, max, label) => {
    el.querySelector(`#${id}`)?.addEventListener('change', async (e) => {
      const v = Number(e.target.value);
      if (!Number.isFinite(v) || v < min || v > max) {
        toast(`${label}要在 ${min}–${max} 之间`);
        e.target.value = Number(ctx.settings[key]) || min;
        return;
      }
      await ctx.saveSettings({ [key]: v });
      toast('已保存', 'good');
    });
  };
  bindNum('calTarget', 'calorieTarget', 800, 5000, '热量目标');
  bindNum('weight', 'weight', 30, 200, '体重');
  bindNum('dailyBudget', 'dailyBudget', 0, 100000, '每日预算');

  el.querySelector('#uploadMascot')?.addEventListener('click', () => el.querySelector('#mascotFile').click());
  el.querySelector('#mascotFile')?.addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const blob = await compressImage(f, 420, 0.82);
      const dataUrl = await blobToDataURL(blob);
      await ctx.saveSettings({ mascotDataUrl: dataUrl });
      toast('换好了', 'good');
      ctx.refresh();
    } catch (err) {
      console.error(err);
      toast('图片读取失败，换一张试试', 'warn');
    }
  });
  el.querySelector('#resetMascot')?.addEventListener('click', async () => {
    await ctx.saveSettings({ mascotDataUrl: '' });
    toast('已恢复默认骑士');
    ctx.refresh();
  });

  el.querySelector('#testCheckin')?.addEventListener('click', () => ctx.navigate('checkin'));

  el.querySelector('#exportData')?.addEventListener('click', async () => {
    try {
      toast('正在打包记录…');
      const data = await exportData({ includePhotos: false });
      downloadText(JSON.stringify(data), `生活手账备份-${todayStr()}.json`);
      toast('备份已导出，去「文件」里收好', 'good');
    } catch (e) {
      console.error(e);
      toast('导出失败，再试一次', 'warn');
    }
  });
  el.querySelector('#exportAll')?.addEventListener('click', async () => {
    try {
      toast('正在打包，照片多的话要等一会儿…');
      const data = await exportData({ includePhotos: true });
      downloadText(JSON.stringify(data), `生活手账完整备份-${todayStr()}.json`);
      toast('完整备份已导出', 'good');
    } catch (e) {
      console.error(e);
      toast('导出失败，照片太多可以先用不含照片的', 'warn');
    }
  });

  el.querySelector('#importBtn')?.addEventListener('click', () => el.querySelector('#importFile').click());
  el.querySelector('#importFile')?.addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const text = await readFileText(f);
      const data = JSON.parse(text);
      const ok = await modal({
        title: '导入会覆盖现在全部数据',
        text: `这个备份有 ${(data.records || []).length} 条记录。导入后，这台设备上现在的记录会被替换，确定吗？`,
        ok: '导入并覆盖', cancel: '取消', danger: true,
      });
      if (!ok) return;
      const res = await importData(data, { replace: true });
      toast(`导入成功：${res.records} 条记录`, 'good');
      setTimeout(() => location.reload(), 800);
    } catch (err) {
      console.error(err);
      toast(err.message || '导入失败，文件可能不对', 'warn');
    }
  });

  el.querySelector('#clearBtn')?.addEventListener('click', async () => {
    const ok1 = await modal({ title: '清空所有数据？', text: '记录、照片、设置都会删掉，不能恢复。建议先导一份备份。', ok: '继续', cancel: '取消', danger: true });
    if (!ok1) return;
    const ok2 = await modal({ title: '真的确定？', text: '最后一次确认：清空后这台设备上什么都不剩。', ok: '清空', cancel: '算了', danger: true });
    if (!ok2) return;
    await clearAll();
    toast('已清空');
    setTimeout(() => location.reload(), 700);
  });

  el.querySelector('#refreshApp')?.addEventListener('click', async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch (e) { console.warn(e); }
    location.reload();
  });
}
