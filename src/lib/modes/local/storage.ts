/* Offline backend: everything in IndexedDB, scoped by the local account. */

import type { PrefsRecord, ProgressRecord, SessionRecord, UserRecord } from '../../types';
import { uid as makeId } from '../../validation';
import { getUserId } from './session';

export { uid } from '../../validation';

const DB_NAME = 'unispeak';
const DB_VERSION = 1;

type Store = 'users' | 'sessions' | 'progress' | 'prefs';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new Error('浏览器没有开放本地存储（IndexedDB）。无痕模式可能禁用了它。')),
      8000,
    );
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      window.clearTimeout(timer);
      reject(new Error('这个浏览器不能使用本地存储'));
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('users')) {
        const users = db.createObjectStore('users', { keyPath: 'id' });
        users.createIndex('email', 'email', { unique: true });
      }
      if (!db.objectStoreNames.contains('sessions')) {
        const s = db.createObjectStore('sessions', { keyPath: 'id' });
        s.createIndex('byUser', 'userId');
      }
      if (!db.objectStoreNames.contains('progress')) {
        db.createObjectStore('progress', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('prefs')) {
        db.createObjectStore('prefs', { keyPath: 'userId' });
      }
    };
    req.onsuccess = () => {
      window.clearTimeout(timer);
      resolve(req.result);
    };
    req.onerror = () => {
      window.clearTimeout(timer);
      reject(req.error ?? new Error('IndexedDB 打开失败'));
    };
  });
  return dbPromise;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB 请求失败'));
  });
}

async function store(name: Store, mode: IDBTransactionMode): Promise<IDBObjectStore> {
  const db = await openDb();
  return db.transaction(name, mode).objectStore(name);
}

export async function putUserRecord(user: UserRecord & { salt: string; hash: string }): Promise<void> {
  await wrap((await store('users', 'readwrite')).put(user));
}

export async function findUserByEmail(email: string): Promise<any | undefined> {
  const s = await store('users', 'readonly');
  return wrap(s.index('email').get(email.toLowerCase()) as IDBRequest<any>);
}

export async function findUserById(id: string): Promise<any | undefined> {
  const s = await store('users', 'readonly');
  return wrap(s.get(id) as IDBRequest<any>);
}

function requireUser(): string {
  const id = getUserId();
  if (!id) throw new Error('请先登录');
  return id;
}

/* ---------------- sessions ---------------- */

export async function listSessions(_userId?: string): Promise<SessionRecord[]> {
  const userId = requireUser();
  const s = await store('sessions', 'readonly');
  const rows = await wrap(s.index('byUser').getAll(userId) as IDBRequest<(SessionRecord & { userId: string })[]>);
  return rows
    .map(({ userId: _u, ...rest }) => rest as SessionRecord)
    .sort((a, b) => b.startedAt - a.startedAt);
}

export async function putSession(record: SessionRecord): Promise<void> {
  const userId = requireUser();
  const s = await store('sessions', 'readwrite');
  const existing = await wrap(s.get(record.id) as IDBRequest<any>);
  await wrap(s.put({ ...record, userId }));
  if (existing && existing.userId === userId) return; // 导入同一条时不重复计数

  const p = await store('progress', 'readwrite');
  const key = `${userId}:${record.scenarioId}`;
  const prev = await wrap(p.get(key) as IDBRequest<any>);
  await wrap(
    p.put({
      id: key,
      userId,
      scenarioId: record.scenarioId,
      bestStars: Math.max(prev?.bestStars ?? 0, record.stars),
      bestScore: Math.max(prev?.bestScore ?? 0, record.score),
      tries: (prev?.tries ?? 0) + 1,
      lastAt: record.endedAt,
    }),
  );
}

export async function importBackup(payload: unknown): Promise<number> {
  const data = payload as { sessions?: unknown };
  const rows = Array.isArray(data?.sessions) ? data.sessions : Array.isArray(payload) ? payload : [];
  let count = 0;
  for (const raw of rows) {
    const row = raw as Partial<SessionRecord>;
    if (!row || typeof row !== 'object') continue;
    if (!row.id || !row.scenarioTitle || !Array.isArray(row.turns)) continue;
    await putSession({
      id: String(row.id),
      scenarioId: String(row.scenarioId ?? ''),
      scenarioTitle: String(row.scenarioTitle),
      level: String(row.level ?? ''),
      startedAt: Number(row.startedAt ?? Date.now()),
      endedAt: Number(row.endedAt ?? Date.now()),
      durationMs: Number(row.durationMs ?? 0),
      turns: row.turns as SessionRecord['turns'],
      score: Number(row.score ?? 0),
      stars: Number(row.stars ?? 0),
    });
    count += 1;
  }
  return count;
}

export async function deleteSession(id: string): Promise<void> {
  const userId = requireUser();
  const s = await store('sessions', 'readwrite');
  const row = await wrap(s.get(id) as IDBRequest<any>);
  if (!row || row.userId !== userId) throw new Error('没有这条记录');
  await wrap(s.delete(id));
}

export async function listProgress(_userId?: string): Promise<ProgressRecord[]> {
  const userId = requireUser();
  const p = await store('progress', 'readonly');
  const rows = await wrap(p.getAll() as IDBRequest<any[]>);
  return rows
    .filter((r) => r.userId === userId)
    .map((r) => ({
      scenarioId: r.scenarioId,
      bestStars: r.bestStars,
      bestScore: r.bestScore,
      tries: r.tries,
      lastAt: r.lastAt,
    }));
}

/* ---------------- prefs ---------------- */

export async function getPrefs(): Promise<PrefsRecord> {
  const userId = requireUser();
  const s = await store('prefs', 'readonly');
  const row = await wrap(s.get(userId) as IDBRequest<PrefsRecord | undefined>);
  return row ?? { rate: 0.95, autoPlay: true, showZh: false };
}

export async function savePrefs(prefs: PrefsRecord): Promise<PrefsRecord> {
  const userId = requireUser();
  const s = await store('prefs', 'readwrite');
  await wrap(s.put({ ...prefs, userId } as any));
  return prefs;
}

/* ---------------- housekeeping ---------------- */

export async function clearAllData(): Promise<void> {
  const userId = requireUser();
  const db = await openDb();
  const tx = db.transaction(['sessions', 'progress'], 'readwrite');
  const sessions = tx.objectStore('sessions');
  const keys = await wrap(sessions.index('byUser').getAllKeys(userId) as IDBRequest<IDBValidKey[]>);
  keys.forEach((k) => sessions.delete(k));
  const progress = tx.objectStore('progress');
  const pkeys = await wrap(progress.getAllKeys() as IDBRequest<IDBValidKey[]>);
  pkeys.forEach((k) => {
    if (String(k).startsWith(`${userId}:`)) progress.delete(k);
  });
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function downloadExport(name?: string): Promise<void> {
  const sessions = await listSessions();
  const payload = {
    app: 'uni-speak',
    exportedAt: new Date().toISOString(),
    sessions,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name ?? `uni-speak-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export { makeId };
