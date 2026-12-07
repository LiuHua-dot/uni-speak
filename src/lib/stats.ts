import type { SessionRecord } from './db';

export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function minutesToday(sessions: SessionRecord[]): number {
  const today = dayKey(Date.now());
  const ms = sessions
    .filter((s) => dayKey(s.startedAt) === today)
    .reduce((sum, s) => sum + s.durationMs, 0);
  return Math.round(ms / 60000);
}

export function minutesThisWeek(sessions: SessionRecord[]): number {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  const ms = sessions
    .filter((s) => s.startedAt >= start.getTime())
    .reduce((sum, s) => sum + s.durationMs, 0);
  return Math.round(ms / 60000);
}

export function streakDays(sessions: SessionRecord[]): number {
  const days = new Set(sessions.map((s) => dayKey(s.startedAt)));
  const cursor = new Date();
  if (!days.has(dayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dayKey(cursor.getTime())) && streak < 999) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function avgScore(sessions: SessionRecord[]): number {
  if (!sessions.length) return 0;
  return Math.round(sessions.reduce((sum, s) => sum + s.score, 0) / sessions.length);
}

export function totalTurns(sessions: SessionRecord[]): number {
  return sessions.reduce((sum, s) => sum + s.turns.length, 0);
}

export function msThisWeek(sessions: SessionRecord[]): number {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  return sessions.filter((s) => s.startedAt >= start.getTime()).reduce((sum, s) => sum + s.durationMs, 0);
}

export function fmtMinutes(ms: number): string {
  if (ms <= 0) return '0 分钟';
  if (ms < 60_000) return '不到 1 分钟';
  return `${Math.round(ms / 60_000)} 分钟`;
}