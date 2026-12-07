/* Offline accounts: email + password, PBKDF2-hashed, kept in this browser only. */

import type { PrefsRecord, UserRecord } from '../../types';
import { isValidEmail, passwordProblem, uid } from '../../validation';
import { findUserByEmail, findUserById, getPrefs, putUserRecord } from './storage';
import { clearUserId, getUserId, setUserId } from './session';

export { isValidEmail, passwordProblem };

const ITERATIONS = 120_000;
const enc = new TextEncoder();

function b64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function unb64(text: string): Uint8Array {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function derive(password: string, salt: Uint8Array): Promise<string> {
  const subtle = crypto.subtle;
  if (!subtle) return `plain:${b64(enc.encode(password))}`;
  const key = await subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return b64(new Uint8Array(bits));
}

function publicUser(row: any): UserRecord {
  return { id: row.id, email: row.email, name: row.name, createdAt: row.createdAt };
}

export async function register(email: string, password: string, name: string): Promise<UserRecord> {
  const normalized = email.trim().toLowerCase();
  if (!isValidEmail(normalized)) throw new Error('邮箱格式不对');
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  if (await findUserByEmail(normalized)) throw new Error('这个邮箱已经注册过了');

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const row = {
    id: uid('u'),
    email: normalized,
    name: name.trim() || normalized.split('@')[0],
    salt: b64(salt),
    hash: await derive(password, salt),
    createdAt: Date.now(),
  };
  await putUserRecord(row);
  setUserId(row.id);
  return publicUser(row);
}

export async function login(email: string, password: string): Promise<UserRecord> {
  const row = await findUserByEmail(email.trim().toLowerCase());
  if (!row) throw new Error('没有找到这个邮箱');
  const hash = await derive(password, unb64(row.salt));
  if (hash !== row.hash) throw new Error('密码不对');
  setUserId(row.id);
  return publicUser(row);
}

export async function logout(): Promise<void> {
  clearUserId();
}

export async function me(): Promise<{ user: UserRecord; prefs: PrefsRecord } | null> {
  const id = getUserId();
  if (!id) return null;
  const row = await findUserById(id);
  if (!row) {
    clearUserId();
    return null;
  }
  return { user: publicUser(row), prefs: await getPrefs() };
}
