export type Direction = 'forward' | 'back';
export type RouteListener = (path: string, dir: Direction) => void;

let listener: RouteListener | null = null;
let programmatic = false;

export function currentPath(): string {
  const raw = (location.hash || '').replace(/^#/, '');
  return raw.startsWith('/') ? raw : '/home';
}

export function navigate(path: string, replace = false): void {
  const target = '#' + path;
  if (location.hash === target) {
    programmatic = false;
    listener?.(currentPath(), 'forward');
    return;
  }
  programmatic = true;
  if (replace) {
    history.replaceState(null, '', target);
    programmatic = false;
    listener?.(currentPath(), 'forward');
  } else {
    location.hash = target;
  }
}

export function back(fallback = '/home'): void {
  if (history.length > 1) history.back();
  else navigate(fallback);
}

export function onChange(fn: RouteListener): void {
  listener = fn;
  window.addEventListener('hashchange', () => {
    const dir: Direction = programmatic ? 'forward' : 'back';
    programmatic = false;
    listener?.(currentPath(), dir);
  });
}

export function start(): void {
  listener?.(currentPath(), 'forward');
}

export function parse(path: string): { name: string; param?: string } {
  const clean = path.replace(/^\/+/, '').split('?')[0];
  const [name, param] = clean.split('/');
  return { name: name || 'home', param };
}
