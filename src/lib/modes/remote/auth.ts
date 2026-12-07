/* Remote backend: session lives in an httpOnly cookie, issued by the server. */

import { ApiError, request } from '../../api';
import type { PrefsRecord, UserRecord } from '../../types';

export { isValidEmail, passwordProblem } from '../../validation';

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
    /* 已经断开也算登出 */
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
