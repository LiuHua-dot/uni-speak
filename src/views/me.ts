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
}
