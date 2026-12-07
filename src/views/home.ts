import { listProgress, listSessions, type ProgressRecord, type SessionRecord } from '../lib/db';
import { stagger } from '../lib/motion';
import { navigate } from '../lib/router';
import { fmtMinutes, minutesToday, msThisWeek, streakDays } from '../lib/stats';
import { state } from '../lib/store';
import { esc, icon, starsMarkup } from '../lib/ui';
import { CATEGORY_LABEL, SCENARIOS, type Scenario } from '../data/scenarios';

const DAILY_GOAL = 10;

const COVER: Record<Scenario['cover'], string> = {
  mascot: './img/mascot.jpg',
  cat: './img/cat.jpg',
  hero: './img/hero.jpg',
};

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return '夜深了';
  if (hour < 11) return '早上好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

function scenarioCard(scenario: Scenario, progress: Map<string, ProgressRecord>): string {
  const record = progress.get(scenario.id);
  const stars = record?.bestStars ?? 0;
  return `
    <md-outlined-card class="sc-card" data-id="${scenario.id}" tabindex="0" role="button"
      aria-label="${esc(scenario.title)}，${scenario.level}，${scenario.turns.length} 轮">
      <md-ripple></md-ripple>
      <div class="sc-cover">
        <img src="${COVER[scenario.cover]}" alt="" loading="lazy" />
        <span class="sc-level">${scenario.level}</span>
      </div>
      <div class="sc-body">
        <h3 class="t-title-medium">${esc(scenario.title)}</h3>
        <p class="sc-en t-body-small muted">${esc(scenario.titleEn)}</p>
        <div class="sc-foot">
          <span class="t-body-small muted">${scenario.turns.length} 轮 · ${scenario.minutes} 分钟</span>
          <span class="sc-stars">${stars ? starsMarkup(stars, 15) : '<span class="t-body-small muted">未练</span>'}</span>
        </div>
      </div>
    </md-outlined-card>`;
}

export async function renderHome(host: HTMLElement): Promise<void> {
  const user = state.user;
  if (!user) return;

  const [sessions, progressList] = await Promise.all([listSessions(user.id), listProgress(user.id)]);
  const progress = new Map(progressList.map((p) => [p.scenarioId, p]));

  const todayMinutes = minutesToday(sessions);
  const weekMs = msThisWeek(sessions);
  const streak = streakDays(sessions);
  const goalPct = Math.min(100, Math.round((todayMinutes / DAILY_GOAL) * 100));

  const recent = sessions[0];
  const nextScenario = recent
    ? SCENARIOS.find((s) => s.id === recent.scenarioId) ?? SCENARIOS[0]
    : SCENARIOS[0];
  const continued = progress.get(nextScenario.id);

  const categories = Object.keys(CATEGORY_LABEL) as Scenario['category'][];

  host.innerHTML = `
    <div class="page home">
      <header class="home-head">
        <div>
          <p class="t-label-large muted">${greeting()}</p>
          <h1 class="t-headline-medium">${esc(user.name)}</h1>
        </div>
        <button class="avatar-btn pressable" type="button" data-go="/me" aria-label="我的">
          <img class="avatar" src="./img/avatar.jpg" alt="" />
        </button>
      </header>

      <section class="hero">
        <div class="hero-copy">
          <p class="t-label-medium muted">${recent ? '接着上次' : '从这里开始'}</p>
          <h2 class="t-title-large">${esc(nextScenario.title)}</h2>
          <p class="t-body-small muted">${esc(nextScenario.persona)} · ${nextScenario.turns.length} 轮</p>
          <md-filled-button data-start="${nextScenario.id}">
            ${icon('mic', 18)}
            ${recent ? '继续练习' : '开始练习'}
          </md-filled-button>
        </div>
        <img class="hero-art" src="./img/hero.jpg" alt="" />
      </section>

      <section class="goal-card">
        <div class="goal-top">
          <span class="t-label-large">今日目标</span>
          <span class="t-label-large ${goalPct >= 100 ? 'primary-text' : 'muted'}">
            ${todayMinutes} / ${DAILY_GOAL} 分钟
          </span>
        </div>
        <md-linear-progress value="${goalPct}"></md-linear-progress>
        <p class="t-body-small muted">
          连续 ${streak} 天 · 本周 ${fmtMinutes(weekMs)} · ${sessions.length} 次练习
        </p>
      </section>

      <div class="section-head">
        <h2>选一个场景</h2>
        <p>${SCENARIOS.length} 个场景</p>
      </div>

      <div class="chips-row" role="group" aria-label="场景分类">
        <md-filter-chip label="全部" selected data-cat="all"></md-filter-chip>
        ${categories
          .map((c) => `<md-filter-chip label="${CATEGORY_LABEL[c]}" data-cat="${c}"></md-filter-chip>`)
          .join('')}
      </div>

      <div class="sc-grid" id="sc-grid">
        ${SCENARIOS.map((s) => scenarioCard(s, progress)).join('')}
      </div>
    </div>`;

  const grid = host.querySelector<HTMLElement>('#sc-grid')!;

  const bindCards = () => {
    grid.querySelectorAll<HTMLElement>('.sc-card').forEach((card) => {
      const go = () => navigate(`/practice/${card.dataset.id}`);
      card.addEventListener('click', go);
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          go();
        }
      });
    });
  };
  bindCards();

  host.querySelector('[data-start]')?.addEventListener('click', (event) => {
    const id = (event.currentTarget as HTMLElement).dataset.start;
    if (id) navigate(`/practice/${id}`);
  });
  host.querySelector('[data-go="/me"]')?.addEventListener('click', () => navigate('/me'));

  host.querySelectorAll<HTMLElement>('md-filter-chip[data-cat]').forEach((chip) => {
    chip.addEventListener('click', () => {
      host.querySelectorAll<HTMLElement>('md-filter-chip[data-cat]').forEach((other) => {
        (other as any).selected = other === chip;
      });
      const cat = chip.dataset.cat;
      grid.innerHTML = SCENARIOS.filter((s) => cat === 'all' || s.category === cat)
        .map((s) => scenarioCard(s, progress))
        .join('');
      bindCards();
      stagger(grid, '.sc-card', 35);
    });
  });

  stagger(host, '.sc-card', 35);
  void continued;
}
