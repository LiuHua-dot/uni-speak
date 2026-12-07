import { PROVIDERS, loadAiConfig, saveAiConfig, testConnection } from '../lib/ai';
import { clearAllData, downloadExport, importBackup, listSessions } from '../lib/db';
import { IS_STATIC } from '../lib/mode';
import { popIn } from '../lib/motion';
import { navigate } from '../lib/router';
import { avgScore, fmtMinutes, msThisWeek, streakDays, totalTurns } from '../lib/stats';
import { patchPrefs, signOut, state } from '../lib/store';
import { confirmDialog, esc, fmtDate, icon, toast } from '../lib/ui';

const RATES: { label: string; value: number }[] = [
  { label: '慢', value: 0.75 },
  { label: '正常', value: 0.95 },
  { label: '快', value: 1.1 },
];

export async function renderMe(host: HTMLElement): Promise<void> {
  const user = state.user;
  if (!user) return;
  const prefs = state.prefs;
  const sessions = await listSessions();
  const ai = loadAiConfig();

  const rate = prefs?.rate ?? 0.95;
  const autoPlay = prefs?.autoPlay ?? true;
  const showZh = prefs?.showZh ?? false;

  host.innerHTML = `
    <div class="page me">
      <header class="me-head">
        <img class="avatar me-avatar" src="./img/avatar.jpg" alt="" />
        <div class="me-id">
          <h1 class="t-headline-small">${esc(user.name)}</h1>
          <p class="t-body-small muted">${esc(user.email)}</p>
          <p class="t-body-small muted">加入于 ${fmtDate(user.createdAt)}</p>
        </div>
      </header>

      <section class="stat-grid">
        <div class="stat-tile"><b>${sessions.length}</b><span>次练习</span></div>
        <div class="stat-tile"><b>${totalTurns(sessions)}</b><span>轮对话</span></div>
        <div class="stat-tile"><b>${avgScore(sessions)}</b><span>平均分</span></div>
        <div class="stat-tile"><b>${streakDays(sessions)}</b><span>连续天数</span></div>
      </section>

      <p class="t-body-small muted me-week">本周开口 ${fmtMinutes(msThisWeek(sessions))}</p>

      <h2 class="section-label t-title-small">朗读</h2>
      <section class="setting-card">
        <div class="setting-row">
          <div class="setting-copy"><b class="t-body-large">示范语速</b><small class="muted t-body-small">播报场景句子时的速度</small></div>
          <div class="rate-chips">
            ${RATES.map(
              (r) =>
                `<md-filter-chip label="${r.label}" data-rate="${r.value}" ${
                  Math.abs(rate - r.value) < 0.05 ? 'selected' : ''
                }></md-filter-chip>`,
            ).join('')}
          </div>
        </div>
        <md-divider></md-divider>
        <div class="setting-row">
          <div class="setting-copy"><b class="t-body-large">自动播放</b><small class="muted t-body-small">进入新一轮时自动朗读</small></div>
          <md-switch id="sw-autoplay" ${autoPlay ? 'selected' : ''} aria-label="自动播放"></md-switch>
        </div>
        <md-divider></md-divider>
        <div class="setting-row">
          <div class="setting-copy"><b class="t-body-large">显示中文</b><small class="muted t-body-small">默认显示句子的中文</small></div>
          <md-switch id="sw-zh" ${showZh ? 'selected' : ''} aria-label="显示中文"></md-switch>
        </div>
      </section>

      <h2 class="section-label t-title-small">AI 对话</h2>
      <section class="setting-card">
        ${
          ai
            ? `<div class="setting-row">
                <div class="setting-copy"><b class="t-body-large">已连接 · ${esc(ai.model)}</b><small class="muted t-body-small">${esc(ai.baseUrl)}</small></div>
                ${icon('check_circle', 22)}
              </div>
              <md-divider></md-divider>
              <button class="setting-row as-button" type="button" data-act="ai-edit">
                <div class="setting-copy"><b class="t-body-large">修改配置</b><small class="muted t-body-small">换模型或换 Key</small></div>
                ${icon('tune', 22)}
              </button>
              <md-divider></md-divider>
              <button class="setting-row as-button danger" type="button" data-act="ai-off">
                <div class="setting-copy"><b class="t-body-large">断开 AI</b><small class="muted t-body-small">回到本地评分</small></div>
                ${icon('link_off', 22)}
              </button>`
            : `<div class="setting-row">
                <div class="setting-copy"><b class="t-body-large">接入大模型，真实对话</b><small class="muted t-body-small">填一个 OpenAI 兼容的 Key，陪练会真的接你的话并纠错</small></div>
              </div>
              <md-divider></md-divider>
              <div class="ai-form">
                <div class="rate-chips" id="ai-providers">
                  ${PROVIDERS.map(
                    (p) =>
                      `<md-filter-chip label="${esc(p.name)}" data-provider="${p.id}"></md-filter-chip>`,
                  ).join('')}
                </div>
                <md-outlined-text-field id="ai-base" label="接口地址" value="https://api.deepseek.com/v1"></md-outlined-text-field>
                <md-outlined-text-field id="ai-model" label="模型" value="deepseek-chat"></md-outlined-text-field>
                <md-outlined-text-field id="ai-key" label="API Key" type="password"></md-outlined-text-field>
                <md-filled-button data-act="ai-save" id="ai-save">保存并测试</md-filled-button>
                <p class="t-body-small muted">Key 只存在这台设备的浏览器里，请求直接从本机发往服务商。没配置也能用，只是退回本地规则评分。</p>
              </div>`
        }
      </section>

      <h2 class="section-label t-title-small">数据</h2>
      <section class="setting-card">
        <button class="setting-row as-button" type="button" data-act="export">
          <div class="setting-copy"><b class="t-body-large">导出备份</b><small class="muted t-body-small">下载一份 JSON，留个底</small></div>
          ${icon('download', 22)}
        </button>
        <md-divider></md-divider>
        <button class="setting-row as-button" type="button" data-act="import">
          <div class="setting-copy"><b class="t-body-large">导入备份</b><small class="muted t-body-small">把之前导出的 JSON 合并回来</small></div>
          ${icon('upload', 22)}
        </button>
        <md-divider></md-divider>
        <button class="setting-row as-button danger" type="button" data-act="wipe">
          <div class="setting-copy"><b class="t-body-large">清空练习数据</b><small class="muted t-body-small">账号保留，删除全部记录与进度</small></div>
          ${icon('delete', 22)}
        </button>
      </section>

      <div class="me-actions">
        <md-outlined-button data-act="signout">${icon('logout', 18)}退出登录</md-outlined-button>
      </div>

      <p class="me-note t-body-small muted">${
        IS_STATIC
          ? '账号和记录只存在这台浏览器。换设备请用「导出备份」再导入。'
          : '记录保存在服务器上，跟账号走。换电脑、换手机登录同一个邮箱，进度都在。'
      }</p>
      <input type="file" id="import-file" accept="application/json,.json" hidden />
    </div>`;

  popIn(host.querySelector('.me') as HTMLElement);

  host.querySelectorAll<HTMLElement>('md-filter-chip[data-rate]').forEach((chip) => {
    chip.addEventListener('click', async () => {
      host.querySelectorAll<HTMLElement>('md-filter-chip[data-rate]').forEach((c) => {
        (c as any).selected = c === chip;
      });
      await patchPrefs({ rate: Number(chip.dataset.rate) });
      toast('语速已更新');
    });
  });

  host.querySelector('#sw-autoplay')?.addEventListener('change', async (event) => {
    await patchPrefs({ autoPlay: (event.target as any).selected as boolean });
  });

  host.querySelector('#sw-zh')?.addEventListener('change', async (event) => {
    await patchPrefs({ showZh: (event.target as any).selected as boolean });
  });

  host.querySelector('[data-act="import"]')?.addEventListener('click', () => {
    host.querySelector<HTMLInputElement>('#import-file')?.click();
  });

  host.querySelector<HTMLInputElement>('#import-file')?.addEventListener('change', async (event) => {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = await importBackup(JSON.parse(text));
      toast(count ? `导入了 ${count} 条记录` : '这个文件里没有记录');
      if (count) navigate('/records', true);
    } catch {
      toast('文件读不出来，确认是导出的 JSON');
    }
    (event.target as HTMLInputElement).value = '';
  });

  host.querySelector('[data-act="export"]')?.addEventListener('click', () => {
    if (!sessions.length) {
      toast('还没有记录可以导出');
      return;
    }
    void downloadExport();
  });

  host.querySelector('[data-act="wipe"]')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      headline: '清空所有练习数据？',
      body: '账号会保留，但练习记录和进度都会删除，且不能恢复。',
      confirmLabel: '清空',
      danger: true,
    });
    if (!ok) return;
    try {
      await clearAllData();
      toast('已清空');
      navigate('/home', true);
    } catch (error) {
      toast(error instanceof Error ? error.message : '清空失败');
    }
  });

  host.querySelector('[data-act="signout"]')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      headline: '退出登录？',
      body: IS_STATIC
        ? `退出前会自动把 ${sessions.length} 条记录导出成一个 JSON 文件，下次登录可以再导入。`
        : '记录还在服务器上，下次登录同一个邮箱就能接着用。',
      confirmLabel: '退出',
    });
    if (!ok) return;
    if (sessions.length) {
      await downloadExport();
      toast(`已导出 ${sessions.length} 条记录`);
      await new Promise((r) => setTimeout(r, 600));
    }
    await signOut();
    window.dispatchEvent(new CustomEvent('app:signedout'));
  });
  /* ---------- AI 配置 ---------- */
  const pickProvider = (id: string) => {
    const p = PROVIDERS.find((x) => x.id === id);
    if (!p) return;
    const base = host.querySelector('#ai-base') as any;
    const model = host.querySelector('#ai-model') as any;
    if (base) base.value = p.baseUrl;
    if (model) model.value = p.model;
  };

  host.querySelectorAll<HTMLElement>('md-filter-chip[data-provider]').forEach((chip) => {
    chip.addEventListener('click', () => {
      host.querySelectorAll<HTMLElement>('md-filter-chip[data-provider]').forEach((c) => {
        (c as any).selected = c === chip;
      });
      pickProvider(chip.dataset.provider ?? '');
    });
  });

  host.querySelector('[data-act="ai-edit"]')?.addEventListener('click', () => {
    const current = loadAiConfig();
    saveAiConfig(null);
    void renderMe(host).then(() => {
      const base = host.querySelector('#ai-base') as any;
      const model = host.querySelector('#ai-model') as any;
      const key = host.querySelector('#ai-key') as any;
      if (base && current) base.value = current.baseUrl;
      if (model && current) model.value = current.model;
      if (key && current) key.value = current.apiKey;
    });
  });

  host.querySelector('[data-act="ai-off"]')?.addEventListener('click', () => {
    saveAiConfig(null);
    toast('已断开 AI');
    void renderMe(host);
  });

  host.querySelector('[data-act="ai-save"]')?.addEventListener('click', async () => {
    const baseUrl = String((host.querySelector('#ai-base') as any)?.value ?? '').trim();
    const model = String((host.querySelector('#ai-model') as any)?.value ?? '').trim();
    const apiKey = String((host.querySelector('#ai-key') as any)?.value ?? '').trim();
    if (!baseUrl || !model || !apiKey) {
      toast('接口地址、模型、Key 都要填');
      return;
    }
    const btn = host.querySelector('#ai-save') as any;
    if (btn) btn.disabled = true;
    saveAiConfig({ baseUrl, model, apiKey });
    try {
      const reply = await testConnection();
      toast(`连通了：${reply.slice(0, 16)}`);
      void renderMe(host);
    } catch (error) {
      saveAiConfig(null);
      toast((error as Error).message || '连不上，检查地址和 Key');
      if (btn) btn.disabled = false;
    }
  });
}