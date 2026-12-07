import { deleteSession, listSessions, type SessionRecord } from '../lib/db';
import { stagger } from '../lib/motion';
import { navigate } from '../lib/router';
import { state } from '../lib/store';
import { confirmDialog, esc, fmtDate, fmtDuration, icon, openSheet, starsMarkup, toast } from '../lib/ui';

function scoreTone(score: number): string {
  if (score >= 80) return 'var(--md-sys-color-primary)';
  if (score >= 55) return 'var(--md-sys-color-tertiary)';
  return 'var(--md-sys-color-error)';
}

function rowMarkup(session: SessionRecord): string {
  return `
    <div class="rec-row" data-id="${session.id}" tabindex="0" role="button">
      <div class="rec-main">
        <b class="t-title-small">${esc(session.scenarioTitle)}</b>
        <span class="t-body-small muted">${fmtDate(session.startedAt)} · ${fmtDuration(
          session.durationMs,
        )} · ${session.turns.length} 轮</span>
      </div>
      <div class="rec-stars">${starsMarkup(session.stars, 14)}</div>
      <div class="rec-score" style="color:${scoreTone(session.score)}">${session.score}</div>
      <button class="icon-round rec-del" type="button" data-del="${session.id}" aria-label="删除记录">
        ${icon('delete', 20)}
      </button>
    </div>`;
}

export async function renderRecords(host: HTMLElement): Promise<void> {
  const user = state.user;
  if (!user) return;

  const sessions = await listSessions(user.id);
  let query = '';

  host.innerHTML = `
    <div class="page records">
      <header class="page-head">
        <h1 class="t-headline-medium">练习记录</h1>
        <p class="t-body-medium muted">${sessions.length ? `共 ${sessions.length} 次` : '还没有记录'}</p>
      </header>

      ${
        sessions.length
          ? `<md-outlined-text-field id="search" type="search" label="搜索场景" placeholder="搜索场景">
              <md-icon slot="leading-icon">search</md-icon>
            </md-outlined-text-field>`
          : ''
      }

      <div class="rec-list" id="rec-list">
        ${
          sessions.length
            ? sessions.map(rowMarkup).join('')
            : `<div class="empty">
                <img src="./img/cat.jpg" alt="" />
                <h3>还没有练习记录</h3>
                <p>练完一个场景，这里会按时间列出成绩和逐轮表现。</p>
                <md-filled-button data-act="go">去练一个场景</md-filled-button>
              </div>`
        }
      </div>
    </div>`;

  const list = host.querySelector<HTMLElement>('#rec-list')!;

  const refresh = async () => {
    const next = await listSessions(user.id);
    list.innerHTML = next.length
      ? next
          .filter((s) => !query || s.scenarioTitle.toLowerCase().includes(query))
          .map(rowMarkup)
          .join('')
      : `<div class="empty"><img src="./img/cat.jpg" alt="" /><h3>还没有练习记录</h3>
         <p>练完一个场景，这里会按时间列出成绩和逐轮表现。</p>
         <md-filled-button data-act="go">去练一个场景</md-filled-button></div>`;
    bind();
    stagger(list, '.rec-row', 30);
  };

  const bind = () => {
    list.querySelectorAll<HTMLElement>('.rec-row').forEach((row) => {
      const open = () => void openDetail(row.dataset.id ?? '');
      row.addEventListener('click', (event) => {
        if ((event.target as HTMLElement).closest('[data-del]')) return;
        open();
      });
      row.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      });
    });
    list.querySelectorAll<HTMLElement>('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async (event) => {
        event.stopPropagation();
        const id = btn.dataset.del ?? '';
        const ok = await confirmDialog({
          headline: '删除这条记录？',
          body: '删除后不能恢复。',
          confirmLabel: '删除',
          danger: true,
        });
        if (!ok) return;
        await deleteSession(id);
        toast('已删除');
        await refresh();
      });
    });
    list.querySelector('[data-act="go"]')?.addEventListener('click', () => navigate('/home'));
  };

  const openDetail = async (id: string) => {
    const session = sessions.find((s) => s.id === id);
    if (!session) return;
    const body = `
      <div class="detail-stats">
        <div><span class="t-label-small muted">成绩</span><b style="color:${scoreTone(
          session.score,
        )}">${session.score}</b></div>
        <div><span class="t-label-small muted">用时</span><b>${fmtDuration(session.durationMs)}</b></div>
        <div><span class="t-label-small muted">轮数</span><b>${session.turns.length}</b></div>
      </div>
      <div class="detail-turns">
        ${session.turns
          .map(
            (t, i) => `<div class="detail-turn">
              <div class="detail-turn-head">
                <span class="t-label-small muted">第 ${i + 1} 轮 · ${t.mode === 'repeat' ? '复述' : '回答'}</span>
                <b style="color:${scoreTone(t.score)}">${t.score}</b>
              </div>
              <p class="t-body-small">${esc(t.npcEn)}</p>
              <p class="t-body-small muted">你：${esc(t.transcript || '（没有内容）')}</p>
              ${
                t.missed.length
                  ? `<p class="t-body-small muted">漏掉：${esc(t.missed.slice(0, 6).join('、'))}</p>`
                  : ''
              }
            </div>`,
          )
          .join('')}
      </div>`;

    const action = await openSheet({
      headline: esc(session.scenarioTitle),
      body,
      actions: [
        { label: '关闭', value: 'close', primary: true },
        { label: '删除这条', value: 'delete' },
      ],
    });

    if (action === 'delete') {
      const ok = await confirmDialog({ headline: '删除这条记录？', body: '删除后不能恢复。', confirmLabel: '删除', danger: true });
      if (!ok) return;
      await deleteSession(session.id);
      toast('已删除');
      await refresh();
    }
  };

  bind();
  stagger(host, '.rec-row', 30);

  host.querySelector('#search')?.addEventListener('input', (event) => {
    query = ((event.target as any).value ?? '').trim().toLowerCase();
    void refresh();
  });
}
