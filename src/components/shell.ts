import { navigate } from '../lib/router';
import { state } from '../lib/store';
import { icon } from '../lib/ui';

const NAV = [
  { path: '/home', label: '学习', icon: 'school' },
  { path: '/records', label: '记录', icon: 'history' },
  { path: '/me', label: '我的', icon: 'person' },
];

function railItem(item: (typeof NAV)[number]): string {
  return `<button class="rail-item" type="button" data-nav="${item.path}">
    ${icon(item.icon, 22)}<span>${item.label}</span>
  </button>`;
}

function tabItem(item: (typeof NAV)[number]): string {
  return `<button class="nav-item" type="button" data-nav="${item.path}">
    <span class="nav-pill">${icon(item.icon, 22)}</span><span>${item.label}</span>
  </button>`;
}

export function mountShell(root: HTMLElement, onNavigate: (path: string) => void): HTMLElement {
  const user = state.user;
  root.innerHTML = `
    <div class="shell">
      <aside class="rail">
        <button class="rail-brand" type="button" data-nav="/home" aria-label="回到首页">
          <img src="./img/avatar.jpg" alt="" />
          <span class="rail-brand-text"><b>开口练</b><small>大学英语口语</small></span>
        </button>
        <nav class="rail-nav">${NAV.map(railItem).join('')}</nav>
        <div class="rail-foot">
          <div class="rail-user">
            <img class="avatar" src="./img/avatar.jpg" alt="" />
            <span class="who"><b>${user?.name ?? ''}</b><small>${user?.email ?? ''}</small></span>
          </div>
        </div>
      </aside>
      <main class="main"><div class="host" id="view-host"></div></main>
    </div>
    <nav class="navbar" aria-label="主导航">${NAV.map(tabItem).join('')}</nav>`;

  root.querySelectorAll<HTMLElement>('[data-nav]').forEach((node) => {
    node.addEventListener('click', () => onNavigate(node.dataset.nav ?? '/home'));
  });

  return root.querySelector<HTMLElement>('#view-host')!;
}

export function setActive(path: string): void {
  const base = '/' + (path.replace(/^\/+/, '').split('/')[0] || 'home');
  document.querySelectorAll<HTMLElement>('[data-nav]').forEach((node) => {
    const nav = node.dataset.nav ?? '';
    if (nav === base) node.setAttribute('aria-current', 'page');
    else node.removeAttribute('aria-current');
  });
}

export function go(path: string): void {
  navigate(path);
}
