/* Account calls. The session lives in an httpOnly cookie set by the server,
   so nothing secret is kept in the browser. */

import { ApiError, request } from './api';
import type { PrefsRecord, UserRecord } from './db';

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(value.trim());
}

export function passwordProblem(value: string): string | null {
  if (value.length < 6) return '密码至少 6 位';
  if (value.length > 200) return '密码太长了';
  return null;
}

export async function register(email: string, password: string, name: string): Promise<UserRecord> {
  const data = await request<{ user: UserRecord }>('/api/auth/register', {
    method: 'POST',
    body: { email, password, name },
  });
  return data.user;
}

export async function login(email: string, password: string): Promise<UserRecord> {
  const data = await request<{ user: UserRecord }>('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  return data.user;
}

export async function logout(): Promise<void> {
  try {
    await request('/api/auth/logout', { method: 'POST' });
  } catch {
    /* 已经断开也当作登出 */
  }
}

export async function me(): Promise<{ user: UserRecord; prefs: PrefsRecord } | null> {
  try {
    return await request<{ user: UserRecord; prefs: PrefsRecord }>('/api/auth/me');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}
