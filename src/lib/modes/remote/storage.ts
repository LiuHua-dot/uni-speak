/* Remote backend: records live on the server, keyed by the logged-in account. */

import { request } from '../../api';
import { uid as makeId } from '../../validation';
import type { PrefsRecord, ProgressRecord, SessionRecord } from '../../types';

export { uid } from '../../validation';

export async function listSessions(_userId?: string): Promise<SessionRecord[]> {
  const data = await request<{ sessions: SessionRecord[] }>('/api/sessions');
  return data.sessions;
}

export async function putSession(record: SessionRecord): Promise<void> {
  await request('/api/sessions', { method: 'POST', body: { session: record } });
}

export async function deleteSession(id: string): Promise<void> {
  await request(`/api/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listProgress(_userId?: string): Promise<ProgressRecord[]> {
  const data = await request<{ progress: ProgressRecord[] }>('/api/progress');
  return data.progress;
}

export async function getPrefs(): Promise<PrefsRecord> {
  const data = await request<{ prefs: PrefsRecord }>('/api/auth/me');
  return data.prefs;
}

export async function savePrefs(prefs: PrefsRecord): Promise<PrefsRecord> {
  return request<PrefsRecord>('/api/prefs', { method: 'PUT', body: prefs });
}

export async function clearAllData(): Promise<void> {
  await request('/api/data', { method: 'DELETE' });
}

export async function downloadExport(name?: string): Promise<void> {
  const a = document.createElement('a');
  a.href = '/api/export';
  a.download = name ?? `uni-speak-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export { makeId };
