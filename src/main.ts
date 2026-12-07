import './styles/tokens.css';
import './styles/base.css';
import './styles/app.css';

import '@material/web/button/filled-button.js';
import '@material/web/button/outlined-button.js';
import '@material/web/button/text-button.js';
import '@material/web/button/filled-tonal-button.js';
import '@material/web/icon/icon.js';
import '@material/web/iconbutton/icon-button.js';
import '@material/web/textfield/outlined-text-field.js';
import '@material/web/progress/linear-progress.js';
import '@material/web/chips/filter-chip.js';
import '@material/web/ripple/ripple.js';
import '@material/web/divider/divider.js';
import '@material/web/dialog/dialog.js';
import '@material/web/switch/switch.js';
import '@material/web/labs/card/outlined-card.js';
import '@material/web/labs/card/elevated-card.js';

import { mountShell, setActive } from './components/shell';
import { setUnauthorizedHandler } from './lib/api';
import { navigate, onChange, parse, start } from './lib/router';
import { bootstrap, state } from './lib/store';
import { popIn } from './lib/motion';
import { toast } from './lib/ui';
import { renderAuth } from './views/auth';
import { renderHome } from './views/home';
import { renderMe } from './views/me';
import { renderPractice } from './views/practice';
import { renderRecords } from './views/records';

const app = document.getElementById('app')!;
let host: HTMLElement | null = null;

async function renderRoute(path: string, dir: 'forward' | 'back'): Promise<void> {
  if (!state.user) {
    navigate('/auth', true);
    return;
  }
  if (!host) return;

  const { name, param } = parse(path);
  if (name === 'auth') {
    navigate('/home', true);
    return;
  }

  setActive(path);
  document.body.classList.toggle('focus-mode', name === 'practice');
  host.innerHTML = '';
  const container = document.createElement('div');
  container.className = 'view';
  host.appendChild(container);
  popIn(container);

  try {
    switch (name) {
      case 'records':
        await renderRecords(container);
        break;
      case 'me':
        await renderMe(container);
        break;
      case 'practice':
        await renderPractice(container, param ?? '');
        break;
      case 'home':
      default:
        await renderHome(container);
        break;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : '加载失败';
    toast(message);
    container.innerHTML = `<div class="page"><div class="empty">
      <h3>这一页没加载出来</h3>
      <p>${message}</p>
      <md-filled-button data-act="retry">重试</md-filled-button>
    </div></div>`;
    container.querySelector('[data-act="retry"]')?.addEventListener('click', () => {
      void renderRoute(location.hash.replace(/^#/, '') || '/home', 'forward');
    });
  }
  void dir;
}

function showAuth(): void {
  document.body.classList.remove('focus-mode');
  host = null;
  app.innerHTML = '';
  renderAuth(app);
  if (!location.hash.startsWith('#/auth')) navigate('/auth', true);
}

async function showApp(): Promise<void> {
  app.innerHTML = '';
  host = mountShell(app, (path) => navigate(path));
  onChange(renderRoute);
  start();
}

async function boot(): Promise<void> {
  try {
    const authed = await bootstrap();
    if (authed) await showApp();
    else showAuth();
  } catch (error) {
    app.innerHTML = `<div class="page boot-error">
      <h1 class="t-headline-small">连不上服务器</h1>
      <p class="t-body-medium muted">${String((error as Error)?.message ?? error)}</p>
      <p class="t-body-small muted">确认服务已经启动，然后刷新页面。</p>
    </div>`;
  }
}

setUnauthorizedHandler(() => {
  if (!state.user) return;
  state.user = null;
  state.prefs = null;
  toast('登录已过期，请重新登录');
  showAuth();
});

window.addEventListener('app:authed', () => {
  void showApp();
});
window.addEventListener('app:signedout', () => {
  showAuth();
});

void boot();
