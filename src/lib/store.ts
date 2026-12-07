import type { PrefsRecord, UserRecord } from './db';
import { me, logout } from './auth';
import { savePrefs } from './db';

export const state = {
  user: null as UserRecord | null,
  prefs: null as PrefsRecord | null,
  booted: false,
};

export function defaultPrefs(): PrefsRecord {
  return { rate: 0.95, autoPlay: true, showZh: false };
}

export async function bootstrap(): Promise<boolean> {
  state.booted = true;
  try {
    const data = await me();
    if (!data) {
      state.user = null;
      state.prefs = null;
      return false;
    }
    state.user = data.user;
    state.prefs = data.prefs ?? defaultPrefs();
    return true;
  } catch {
    return false;
  }
}

export function setUser(user: UserRecord | null): void {
  state.user = user;
}

export function setPrefs(prefs: PrefsRecord): void {
  state.prefs = prefs;
}

export async function loadPrefs(): Promise<PrefsRecord> {
  return state.prefs ?? defaultPrefs();
}

export async function patchPrefs(patch: Partial<PrefsRecord>): Promise<PrefsRecord> {
  const next = { ...(state.prefs ?? defaultPrefs()), ...patch };
  state.prefs = next;
  try {
    const saved = await savePrefs({ rate: next.rate, autoPlay: next.autoPlay, showZh: next.showZh });
    state.prefs = saved;
    return saved;
  } catch {
    return next;
  }
}

export async function signOut(): Promise<void> {
  await logout();
  state.user = null;
  state.prefs = null;
}

export function requireUser(): UserRecord {
  if (!state.user) throw new Error('未登录');
  return state.user;
}
