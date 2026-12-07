/* 开口练 — single-process server: REST API + static hosting for dist/.
   No runtime dependencies beyond Node 22.5+ (node:sqlite, node:http). */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './db.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..');
const DIST = path.join(ROOT, 'dist');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const SESSION_DAYS = 30;
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

const db = openDatabase(DATA_DIR);

/* ---------------------------------------------------------------- helpers */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const COMPRESSIBLE = /^(text\/|application\/(json|javascript)|image\/svg)/;

function send(res, status, body, headers = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body ?? '');
  res.writeHead(status, { 'Content-Length': buf.length, ...headers });
  if (res.req.method === 'HEAD') res.end();
  else res.end(buf);
}

function json(res, status, payload, headers = {}) {
  send(res, status, JSON.stringify(payload), {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
}

function fail(res, status, message, extra = {}) {
  json(res, status, { error: message, ...extra });
}

function readBody(req, limit = 512 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('请求太大了'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('请求格式不对'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function isSecure(req) {
  if (req.socket.encrypted) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return proto === 'https';
}

function cookie(name, value, { maxAge, secure } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (maxAge !== undefined) parts.push(`Max-Age=${maxAge}`);
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');
const newToken = () => crypto.randomBytes(32).toString('base64url');
const newId = (prefix) => `${prefix}_${crypto.randomBytes(9).toString('base64url')}`;

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

function verifyPassword(password, stored) {
  try {
    const [scheme, N, r, p, saltB64, hashB64] = String(stored).split('$');
    if (scheme !== 'scrypt') return false;
    const salt = Buffer.from(saltB64, 'base64');
    const expected = Buffer.from(hashB64, 'base64');
    const actual = crypto.scryptSync(password, salt, expected.length, {
      N: Number(N),
      r: Number(r),
      p: Number(p),
    });
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const int = (v, min, max, fallback = 0) => {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

/* -------------------------------------------------------------- rate limit */

const limits = new Map();
function tooMany(key, max, windowMs) {
  const now = Date.now();
  const entry = limits.get(key);
  if (!entry || entry.resetAt < now) {
    limits.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > max;
}

/* ------------------------------------------------------------------ auth */

function currentUser(req) {
  const token = parseCookies(req.headers.cookie).us_sid;
  if (!token) return null;
  const row = db.findAuthSession(sha256(token));
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.deleteAuthSession(row.token_hash);
    return null;
  }
  const user = db.findUserById(row.user_id);
  return user ? { id: user.id, email: user.email, name: user.name, createdAt: user.created_at } : null;
}

function startSession(res, req, userId) {
  const token = newToken();
  const now = Date.now();
  const expiresAt = now + SESSION_DAYS * 86400_000;
  db.createAuthSession(sha256(token), userId, now, expiresAt);
  res.setHeader(
    'Set-Cookie',
    cookie('us_sid', token, { maxAge: SESSION_DAYS * 86400, secure: isSecure(req) }),
  );
}

function publicUser(row) {
  return { id: row.id, email: row.email, name: row.name, createdAt: row.created_at };
}

/* ------------------------------------------------------------ validation */

function validatePracticeSession(raw) {
  if (!raw || typeof raw !== 'object') return { error: '记录格式不对' };
  const turns = Array.isArray(raw.turns) ? raw.turns.slice(0, 50) : [];
  if (!turns.length) return { error: '记录里没有对话' };

  const cleanTurns = turns.map((t) => ({
    turnId: str(t?.turnId, 80),
    npcEn: str(t?.npcEn, 400),
    mode: t?.mode === 'repeat' ? 'repeat' : 'reply',
    transcript: str(t?.transcript, 800),
    score: int(t?.score, 0, 100),
    missed: Array.isArray(t?.missed) ? t.missed.slice(0, 30).map((w) => str(w, 40)) : [],
    keywordsHit: Array.isArray(t?.keywordsHit)
      ? t.keywordsHit.slice(0, 20).map((w) => str(w, 40))
      : [],
    tip: str(t?.tip, 300),
  }));

  return {
    value: {
      id: str(raw.id, 80) || newId('s'),
      scenarioId: str(raw.scenarioId, 80),
      scenarioTitle: str(raw.scenarioTitle, 120) || '练习',
      level: str(raw.level, 8),
      startedAt: int(raw.startedAt, 0, 4_102_444_800_000, Date.now()),
      endedAt: int(raw.endedAt, 0, 4_102_444_800_000, Date.now()),
      durationMs: int(raw.durationMs, 0, 86_400_000),
      score: int(raw.score, 0, 100),
      stars: int(raw.stars, 0, 3),
      turns: cleanTurns,
    },
  };
}

/* ------------------------------------------------------------------ routes */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const route = url.pathname;
  const method = req.method || 'GET';
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');

  try {
    /* ---------------- api ---------------- */
    if (route.startsWith('/api/')) {
      if (method === 'POST') {
        const ct = String(req.headers['content-type'] || '');
        if (!ct.includes('application/json')) return fail(res, 415, '请用 JSON 提交');
      }

      if (route === '/api/auth/register' && method === 'POST') {
        if (tooMany(`reg:${ip}`, 10, 10 * 60_000)) return fail(res, 429, '试太多次了，过十分钟再来');
        const body = await readBody(req);
        const email = str(body.email, 254).toLowerCase();
        const password = typeof body.password === 'string' ? body.password : '';
        const name = str(body.name, 40) || email.split('@')[0];

        if (!EMAIL_RE.test(email)) return fail(res, 400, '邮箱格式不对');
        if (password.length < 6) return fail(res, 400, '密码至少 6 位');
        if (password.length > 200) return fail(res, 400, '密码太长了');
        if (db.findUserByEmail(email)) return fail(res, 409, '这个邮箱已经注册过了');

        const row = {
          id: newId('u'),
          email,
          name,
          pwHash: hashPassword(password),
          createdAt: Date.now(),
        };
        db.createUser(row);
        startSession(res, req, row.id);
        return json(res, 201, { user: publicUser(row) });
      }

      if (route === '/api/auth/login' && method === 'POST') {
        if (tooMany(`login:${ip}`, 20, 10 * 60_000)) return fail(res, 429, '试太多次了，过十分钟再来');
        const body = await readBody(req);
        const email = str(body.email, 254).toLowerCase();
        const password = typeof body.password === 'string' ? body.password : '';
        if (!email || !password) return fail(res, 400, '邮箱和密码都要填');

        const row = db.findUserByEmail(email);
        if (!row || !verifyPassword(password, row.pw_hash)) {
          return fail(res, 401, '邮箱或密码不对');
        }
        startSession(res, req, row.id);
        return json(res, 200, { user: publicUser(row) });
      }

      if (route === '/api/auth/logout' && method === 'POST') {
        const token = parseCookies(req.headers.cookie).us_sid;
        if (token) db.deleteAuthSession(sha256(token));
        res.setHeader('Set-Cookie', cookie('us_sid', '', { maxAge: 0, secure: isSecure(req) }));
        return json(res, 200, { ok: true });
      }

      /* everything below needs a session */
      const user = currentUser(req);
      if (!user) return fail(res, 401, '请先登录');

      if (route === '/api/auth/me' && method === 'GET') {
        const prefs = db.getPrefs(user.id) || { rate: 0.95, autoplay: 1, show_zh: 0 };
        return json(res, 200, {
          user,
          prefs: { rate: prefs.rate, autoPlay: !!prefs.autoplay, showZh: !!prefs.show_zh },
        });
      }

      if (route === '/api/prefs' && method === 'PUT') {
        const body = await readBody(req, 4096);
        db.setPrefs(user.id, {
          rate: Math.min(1.5, Math.max(0.5, Number(body.rate) || 0.95)),
          autoplay: body.autoPlay !== false,
          showZh: body.showZh === true,
        });
        const prefs = db.getPrefs(user.id);
        return json(res, 200, { rate: prefs.rate, autoPlay: !!prefs.autoplay, showZh: !!prefs.show_zh });
      }

      if (route === '/api/sessions' && method === 'GET') {
        return json(res, 200, { sessions: db.listSessions(user.id) });
      }

      if (route === '/api/sessions' && method === 'POST') {
        const body = await readBody(req);
        const parsed = validatePracticeSession(body.session);
        if (parsed.error) return fail(res, 400, parsed.error);
        db.insertSession(user.id, parsed.value);
        return json(res, 201, { session: parsed.value, count: db.countSessions(user.id) });
      }

      if (route.startsWith('/api/sessions/') && method === 'DELETE') {
        const id = decodeURIComponent(route.slice('/api/sessions/'.length));
        if (!id) return fail(res, 400, '缺少记录 id');
        const removed = db.deleteSession(user.id, id);
        return removed ? json(res, 200, { ok: true }) : fail(res, 404, '没有这条记录');
      }

      if (route === '/api/progress' && method === 'GET') {
        return json(res, 200, {
          progress: db.listProgress(user.id).map((p) => ({
            scenarioId: p.scenario_id,
            bestStars: p.best_stars,
            bestScore: p.best_score,
            tries: p.tries,
            lastAt: p.last_at,
          })),
        });
      }

      if (route === '/api/data' && method === 'DELETE') {
        db.clearData(user.id);
        return json(res, 200, { ok: true });
      }

      if (route === '/api/export' && method === 'GET') {
        const payload = {
          app: 'uni-speak',
          exportedAt: new Date().toISOString(),
          user: { name: user.name, email: user.email },
          sessions: db.listSessions(user.id),
        };
        return send(res, 200, JSON.stringify(payload, null, 2), {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="uni-speak-${new Date()
            .toISOString()
            .slice(0, 10)}.json"`,
          'Cache-Control': 'no-store',
        });
      }

      return fail(res, 404, '没有这个接口');
    }

    /* ---------------- static ---------------- */
    if (method !== 'GET' && method !== 'HEAD') return fail(res, 405, '不支持的方法');

    let rel = decodeURIComponent(route);
    if (rel === '/' || rel === '') rel = '/index.html';
    let file = path.join(DIST, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));

    if (!file.startsWith(DIST)) return fail(res, 403, '不行');

    let stat = null;
    try {
      stat = fs.statSync(file);
    } catch {
      stat = null;
    }
    if (!stat || stat.isDirectory()) {
      // SPA fallback
      file = path.join(DIST, 'index.html');
      try {
        stat = fs.statSync(file);
      } catch {
        return fail(res, 500, '前端还没构建：先运行 npm run build');
      }
    }

    const ext = path.extname(file).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const isHashed = /\/assets\//.test(file) && /-[A-Za-z0-9_-]{8}\./.test(file);
    const cacheControl = isHashed
      ? 'public, max-age=31536000, immutable'
      : ext === '.html'
        ? 'no-cache'
        : 'public, max-age=3600';

    let body = fs.readFileSync(file);
    const headers = { 'Content-Type': type, 'Cache-Control': cacheControl };

    const acceptsGzip = String(req.headers['accept-encoding'] || '').includes('gzip');
    if (acceptsGzip && COMPRESSIBLE.test(type) && body.length > 1024) {
      body = zlib.gzipSync(body);
      headers['Content-Encoding'] = 'gzip';
      headers.Vary = 'Accept-Encoding';
    }

    return send(res, 200, body, headers);
  } catch (error) {
    const status = error?.status || 500;
    if (status === 500) console.error('[error]', method, route, error);
    return fail(res, status, error?.message || '服务器出错了');
  }
});

/* --------------- housekeeping --------------- */
setInterval(() => {
  try {
    db.purgeExpiredAuth(Date.now());
  } catch (error) {
    console.error('[gc]', error);
  }
}, 6 * 3600_000).unref?.();

server.listen(PORT, HOST, () => {
  console.log(`[uni-speak] listening on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  console.log(`static: ${DIST}`);
  console.log(`database: ${path.join(DATA_DIR, 'uni-speak.db')}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  });
}
