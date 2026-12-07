import type { Direction } from './router';

export const SPRING =
  'linear(0, 0.0245, 0.0885, 0.179, 0.2853, 0.3983, 0.5112, 0.6187, 0.717, 0.804, 0.8783, 0.9397, 0.9886, 1.0257, 1.0524, 1.0699, 1.0798, 1.0834, 1.0823, 1.0776, 1.0704, 1.0617, 1.0524, 1.0429, 1.0338, 1.0254, 1.0179, 1.0114, 1.0061, 1.0018, 0.9985, 0.996, 0.9944, 0.9935, 0.9931, 0.9931, 0.9934, 0.994, 0.9947, 0.9954, 1)';

export const SPRING_FAST =
  'linear(0, 0.0256, 0.091, 0.1813, 0.2849, 0.3929, 0.4988, 0.598, 0.6877, 0.7663, 0.8333, 0.8888, 0.9335, 0.9683, 0.9945, 1.0133, 1.026, 1.0337, 1.0375, 1.0384, 1.0372, 1.0345, 1.0309, 1.0269, 1.0227, 1.0187, 1.0149, 1.0116, 1.0086, 1.0061, 1.004, 1.0023, 1.0011, 1.0001, 0.9994, 0.999, 0.9987, 0.9985, 0.9985, 0.9986, 1)';

export function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function slideIn(node: HTMLElement, dir: Direction = 'forward', delay = 0): void {
  if (reducedMotion()) return;
  const x = dir === 'forward' ? 28 : -28;
  node.animate(
    [
      { opacity: 0, transform: `translateX(${x}px)` },
      { opacity: 1, transform: 'none' },
    ],
    { duration: 520, delay, easing: SPRING, fill: 'backwards' },
  );
}

export function popIn(node: HTMLElement, delay = 0): void {
  if (reducedMotion()) return;
  node.animate(
    [
      { opacity: 0, transform: 'translateY(16px) scale(0.985)' },
      { opacity: 1, transform: 'none' },
    ],
    { duration: 540, delay, easing: SPRING, fill: 'backwards' },
  );
}

export function stagger(container: ParentNode, selector: string, step = 45): void {
  if (reducedMotion()) return;
  Array.from(container.querySelectorAll<HTMLElement>(selector)).forEach((node, i) => {
    popIn(node, Math.min(i * step, 320));
  });
}

export function countUp(node: HTMLElement, to: number, duration = 720): void {
  if (reducedMotion()) {
    node.textContent = String(to);
    return;
  }
  const start = performance.now();
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    node.textContent = String(Math.round(to * eased));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function pulse(node: HTMLElement): Animation | null {
  if (reducedMotion()) return null;
  return node.animate(
    [
      { transform: 'scale(1)' },
      { transform: 'scale(1.06)' },
      { transform: 'scale(1)' },
    ],
    { duration: 420, easing: SPRING_FAST },
  );
}
