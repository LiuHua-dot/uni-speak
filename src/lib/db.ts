/* Records live on the server, keyed by the logged-in account.
   The view layer only talks to these functions. */

import { request } from './api';

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  createdAt: number;
}

export interface TurnResult {
  turnId: string;
  npcEn: string;
  mode: 'reply' | 'repeat';
  transcript: string;
  score: number;
  missed: string[];
  keywordsHit: string[];
  tip: string;
}

export interface SessionRecord {
  id: string;
  scenarioId: string;
  scenarioTitle: string;
  level: string;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  turns: TurnResult[];
  score: number;
  stars: number;
}

export interface ProgressRecord {
  scenarioId: string;
  bestStars: number;
  bestScore: number;
  tries: number;
  lastAt: number;
}

export interface PrefsRecord {
  rate: number;
  autoPlay: boolean;
  showZh: boolean;
}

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

export function exportUrl(): string {
  return '/api/export';
}

export function uid(prefix = 'id'): string {
  const rnd = crypto.getRandomValues(new Uint8Array(6));
  return `${prefix}_${Date.now().toString(36)}${Array.from(rnd)
    .map((b) => b.toString(36).padStart(2, '0'))
    .join('')}`;
}
