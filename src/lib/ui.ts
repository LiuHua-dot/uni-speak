import { popIn } from './motion';

export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function icon(name: string, size = 24, cls = ''): string {
  return `<md-icon class="${cls}" style="--md-icon-size:${size}px">${name}</md-icon>`;
}

type ToastOpts = {
  action?: { label: string; run: () => void };
  duration?: number;
};

export function toast(message: string, opts: ToastOpts = {}): void {
  const root = document.getElementById('overlay-root');
  if (!root) return;

  const node = document.createElement('div');
  node.className = 'toast';
  node.setAttribute('role', 'status');
  node.innerHTML = `<span class="toast-text">${esc(message)}</span>`;
  if (opts.action) {
    const btn = document.createElement('button');
    btn.className = 'toast-action';
    btn.type = 'button';
    btn.textContent = opts.action.label;
    btn.addEventListener('click', () => {
      opts.action?.run();
      dismiss();
    });
    node.appendChild(btn);
  }
  root.appendChild(node);
  popIn(node);

  let closed = false;
  const dismiss = () => {
    if (closed) return;
    closed = true;
    node.classList.add('toast-out');
    setTimeout(() => node.remove(), 220);
  };
  setTimeout(dismiss, opts.duration ?? 2800);
}

export interface ConfirmOptions {
  headline: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = document.createElement('md-dialog');
    dialog.innerHTML = `
      <div slot="headline">${esc(options.headline)}</div>
      <div slot="content" class="dialog-body">${esc(options.body ?? '')}</div>
      <div slot="actions">
        <md-text-button value="cancel">${esc(options.cancelLabel ?? '取消')}</md-text-button>
        <md-filled-button class="${options.danger ? 'danger' : ''}" value="confirm">${esc(options.confirmLabel ?? '确定')}</md-filled-button>
      </div>`;

    document.body.appendChild(dialog);

    let settled = false;
    const finish = (value: boolean) => {
      if (settled) return;
      settled = true;
      resolve(value);
      setTimeout(() => dialog.remove(), 220);
    };

    dialog.addEventListener('closed', () => {
      finish((dialog as any).returnValue === 'confirm');
    });
    dialog.querySelectorAll('md-text-button, md-filled-button').forEach((btn) => {
      btn.addEventListener('click', () => {
        (dialog as any).close((btn as HTMLElement).getAttribute('value') ?? 'cancel');
      });
    });

    (dialog as any).show?.();
  });
}

export interface SheetAction {
  label: string;
  value: string;
  primary?: boolean;
}

/** Bottom sheet built on md-dialog (M3 dialog shape, full-width on small screens). */
export function openSheet(options: {
  headline: string;
  body: string;
  actions: SheetAction[];
}): Promise<string | null> {
  return new Promise((resolve) => {
    const dialog = document.createElement('md-dialog');
    dialog.className = 'app-sheet';
    dialog.innerHTML = `
      <div slot="headline">${esc(options.headline)}</div>
      <div slot="content" class="dialog-body">${options.body}</div>
      <div slot="actions">
        ${options.actions
          .map(
            (a) =>
              `<${a.primary ? 'md-filled-button' : 'md-text-button'} value="${esc(a.value)}">${esc(a.label)}</${
                a.primary ? 'md-filled-button' : 'md-text-button'
              }>`,
          )
          .join('')}
      </div>`;
    document.body.appendChild(dialog);

    let settled = false;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      resolve(value);
      setTimeout(() => dialog.remove(), 220);
    };
    dialog.addEventListener('closed', () => finish(((dialog as any).returnValue as string) || null));
    dialog.querySelectorAll('md-text-button, md-filled-button').forEach((btn) => {
      btn.addEventListener('click', () => (dialog as any).close((btn as HTMLElement).getAttribute('value')));
    });
    (dialog as any).show?.();
  });
}

export function fmtDate(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (sameDay) return `今天 ${time}`;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return `昨天 ${time}`;
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${time}`;
}

export function fmtDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m ? `${m} 分 ${s} 秒` : `${s} 秒`;
}

export function mmss(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function starsMarkup(stars: number, size = 22): string {
  return Array.from({ length: 3 })
    .map((_, i) => {
      const filled = i < stars;
      return `<md-icon style="--md-icon-size:${size}px;--icon-fill:${filled ? 1 : 0}" class="${
        filled ? 'star-on' : 'star-off'
      }">star</md-icon>`;
    })
    .join('');
}
