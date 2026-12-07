import { isValidEmail, login, passwordProblem, register } from '../lib/auth';
import { IS_STATIC } from '../lib/mode';
import { popIn } from '../lib/motion';
import { navigate } from '../lib/router';
import { bootstrap, setUser } from '../lib/store';
import { esc, toast } from '../lib/ui';

type Mode = 'login' | 'register';

export function renderAuth(host: HTMLElement): void {
  let mode: Mode = 'login';
  let busy = false;

  const paint = () => {
    host.innerHTML = `
      <div class="page auth">
        <div class="auth-card">
          <div class="auth-head">
            <img class="auth-mascot" src="./img/avatar.jpg" alt="" />
            <h1 class="t-headline-small">开口练</h1>
            <p class="t-body-medium muted">
              ${IS_STATIC ? '大学英语口语陪练 · 记录存在本机' : '大学英语口语陪练 · 记录跟着账号走'}
            </p>
          </div>

          <form class="auth-form" novalidate>
            <md-outlined-text-field id="f-email" label="邮箱" type="email" autocomplete="username"></md-outlined-text-field>
            ${
              mode === 'register'
                ? '<md-outlined-text-field id="f-name" label="昵称" maxlength="20"></md-outlined-text-field>'
                : ''
            }
            <md-outlined-text-field id="f-password" label="密码" type="password"
              supporting-text="${mode === 'register' ? '至少 6 位' : ''}"
              autocomplete="${mode === 'register' ? 'new-password' : 'current-password'}"></md-outlined-text-field>

            <md-filled-button class="auth-submit" type="submit">
              ${mode === 'login' ? '登录' : '创建账号'}
            </md-filled-button>
          </form>

          <p class="auth-switch">
            ${mode === 'login' ? '还没有账号？' : '已经有账号？'}
            <button class="link-btn" type="button" data-toggle>
              ${mode === 'login' ? '注册一个' : '去登录'}
            </button>
          </p>

          <p class="auth-note t-body-small muted">
            ${
              IS_STATIC
                ? '账号和记录只存在这台浏览器。清除浏览器数据会一起丢失，换设备请用导出备份。'
                : '登录后练习记录自动保存在服务器。换电脑、换手机登录同一个邮箱，进度都在。'
            }
          </p>
        </div>
      </div>`;

    host.querySelectorAll<HTMLElement>('md-outlined-text-field').forEach((field) => {
      field.addEventListener('input', () => {
        (field as any).error = false;
      });
    });
    host.querySelector('[data-toggle]')?.addEventListener('click', () => {
      mode = mode === 'login' ? 'register' : 'login';
      paint();
    });
    host.querySelector('form')?.addEventListener('submit', onSubmit);
    popIn(host.querySelector('.auth-card') as HTMLElement);
  };

  const field = (id: string) => host.querySelector<HTMLElement & { value: string; error: boolean; errorText: string }>(`#${id}`);

  const fail = (id: string, message: string) => {
    const node = field(id);
    if (node) {
      node.error = true;
      node.errorText = message;
    }
  };

  const onSubmit = async (event: Event) => {
    event.preventDefault();
    if (busy) return;

    const email = field('f-email')?.value?.trim() ?? '';
    const password = field('f-password')?.value ?? '';
    const name = field('f-name')?.value?.trim() ?? '';

    if (!email) return fail('f-email', '填一下邮箱');
    if (!isValidEmail(email)) return fail('f-email', '邮箱格式不对');
    if (mode === 'register' && !name) return fail('f-name', '填一个昵称');

    const pwdProblem = passwordProblem(password);
    if (pwdProblem) return fail('f-password', pwdProblem);

    busy = true;
    const submit = host.querySelector<HTMLElement>('.auth-submit') as any;
    if (submit) submit.disabled = true;

    try {
      const user = mode === 'login' ? await login(email, password) : await register(email, password, name);
      setUser(user);
      await bootstrap();
      toast(mode === 'login' ? `欢迎回来，${user.name}` : '账号建好了');
      window.dispatchEvent(new CustomEvent('app:authed'));
    } catch (error) {
      const message = error instanceof Error ? error.message : '操作失败';
      toast(message);
      if (/邮箱/.test(message)) fail('f-email', message);
      else fail('f-password', message);
      busy = false;
      const btn = host.querySelector<HTMLElement>('.auth-submit') as any;
      if (btn) btn.disabled = false;
    }
  };

  paint();
}
