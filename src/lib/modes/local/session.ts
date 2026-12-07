/* Which local account is in use on this device. */

const KEY = 'unispeak.session';

export function getUserId(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: string };
    return parsed?.userId ?? null;
  } catch {
    return null;
  }
}

export function setUserId(userId: string): void {
  localStorage.setItem(KEY, JSON.stringify({ userId, at: Date.now() }));
}

export function clearUserId(): void {
  localStorage.removeItem(KEY);
}
