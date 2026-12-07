/* SQLite access layer. Uses the built-in node:sqlite (no native deps). */
import fs from 'node:fs';
import path from 'node:path';

let DatabaseSync;
try {
  ({ DatabaseSync } = await import('node:sqlite'));
} catch {
  console.error('');
  console.error('  当前 Node 版本没有内置 node:sqlite。');
  console.error('  请升级到 Node 24 或更高（在 Render 里设置环境变量 NODE_VERSION=24）。');
  console.error(`  当前版本：${process.version}`);
  console.error('');
  process.exit(1);
}

export function openDatabase(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'uni-speak.db');
  const db = new DatabaseSync(file);

  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA busy_timeout = 5000');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id         TEXT PRIMARY KEY,
      email      TEXT NOT NULL UNIQUE,
      name       TEXT NOT NULL,
      pw_hash    TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_auth_user ON auth_sessions(user_id);

    CREATE TABLE IF NOT EXISTS practice_sessions (
      id             TEXT PRIMARY KEY,
      user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scenario_id    TEXT NOT NULL,
      scenario_title TEXT NOT NULL,
      level          TEXT NOT NULL,
      started_at     INTEGER NOT NULL,
      ended_at       INTEGER NOT NULL,
      duration_ms    INTEGER NOT NULL,
      score          INTEGER NOT NULL,
      stars          INTEGER NOT NULL,
      turns_json     TEXT NOT NULL,
      created_at     INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ps_user ON practice_sessions(user_id, started_at DESC);

    CREATE TABLE IF NOT EXISTS progress (
      user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scenario_id TEXT NOT NULL,
      best_stars  INTEGER NOT NULL DEFAULT 0,
      best_score  INTEGER NOT NULL DEFAULT 0,
      tries       INTEGER NOT NULL DEFAULT 0,
      last_at     INTEGER NOT NULL,
      PRIMARY KEY (user_id, scenario_id)
    );

    CREATE TABLE IF NOT EXISTS prefs (
      user_id   TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      rate      REAL NOT NULL DEFAULT 0.95,
      autoplay  INTEGER NOT NULL DEFAULT 1,
      show_zh   INTEGER NOT NULL DEFAULT 0
    );
  `);

  const q = {
    insertUser: db.prepare(
      'INSERT INTO users (id, email, name, pw_hash, created_at) VALUES (?, ?, ?, ?, ?)',
    ),
    userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    userById: db.prepare('SELECT * FROM users WHERE id = ?'),

    insertAuth: db.prepare(
      'INSERT INTO auth_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    ),
    authByToken: db.prepare('SELECT * FROM auth_sessions WHERE token_hash = ?'),
    deleteAuth: db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?'),
    purgeExpiredAuth: db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?'),

    insertPrefs: db.prepare('INSERT OR IGNORE INTO prefs (user_id) VALUES (?)'),
    prefsByUser: db.prepare('SELECT * FROM prefs WHERE user_id = ?'),
    updatePrefs: db.prepare('UPDATE prefs SET rate = ?, autoplay = ?, show_zh = ? WHERE user_id = ?'),

    listSessions: db.prepare(
      'SELECT * FROM practice_sessions WHERE user_id = ? ORDER BY started_at DESC LIMIT 500',
    ),
    insertSession: db.prepare(`
      INSERT INTO practice_sessions
        (id, user_id, scenario_id, scenario_title, level, started_at, ended_at, duration_ms, score, stars, turns_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING`),
    deleteSession: db.prepare('DELETE FROM practice_sessions WHERE id = ? AND user_id = ?'),
    countSessions: db.prepare('SELECT COUNT(*) AS n FROM practice_sessions WHERE user_id = ?'),

    listProgress: db.prepare('SELECT * FROM progress WHERE user_id = ?'),
    upsertProgress: db.prepare(`
      INSERT INTO progress (user_id, scenario_id, best_stars, best_score, tries, last_at)
      VALUES (?, ?, ?, ?, 1, ?)
      ON CONFLICT(user_id, scenario_id) DO UPDATE SET
        best_stars = MAX(progress.best_stars, excluded.best_stars),
        best_score = MAX(progress.best_score, excluded.best_score),
        tries      = progress.tries + 1,
        last_at    = excluded.last_at`),

    clearUserData: db.prepare('DELETE FROM practice_sessions WHERE user_id = ?'),
    clearUserProgress: db.prepare('DELETE FROM progress WHERE user_id = ?'),
    deleteUserSessions: db.prepare('DELETE FROM auth_sessions WHERE user_id = ?'),
  };

  return {
    raw: db,
    close: () => db.close(),

    createUser(user) {
      q.insertUser.run(user.id, user.email, user.name, user.pwHash, user.createdAt);
      q.insertPrefs.run(user.id);
    },
    findUserByEmail: (email) => q.userByEmail.get(email),
    findUserById: (id) => q.userById.get(id),

    createAuthSession(tokenHash, userId, now, expiresAt) {
      q.insertAuth.run(tokenHash, userId, now, expiresAt);
    },
    findAuthSession: (tokenHash) => q.authByToken.get(tokenHash),
    deleteAuthSession: (tokenHash) => q.deleteAuth.run(tokenHash),
    purgeExpiredAuth: (now) => q.purgeExpiredAuth.run(now),

    getPrefs: (userId) => q.prefsByUser.get(userId),
    setPrefs(userId, prefs) {
      q.insertPrefs.run(userId);
      q.updatePrefs.run(prefs.rate, prefs.autoplay ? 1 : 0, prefs.showZh ? 1 : 0, userId);
    },

    listSessions: (userId) => q.listSessions.all(userId).map(mapSession),
    insertSession(userId, s) {
      q.insertSession.run(
        s.id,
        userId,
        s.scenarioId,
        s.scenarioTitle,
        s.level,
        s.startedAt,
        s.endedAt,
        s.durationMs,
        s.score,
        s.stars,
        JSON.stringify(s.turns),
        Date.now(),
      );
      q.upsertProgress.run(userId, s.scenarioId, s.stars, s.score, s.endedAt);
    },
    deleteSession: (userId, id) => q.deleteSession.run(id, userId).changes > 0,
    countSessions: (userId) => q.countSessions.get(userId).n,

    listProgress: (userId) => q.listProgress.all(userId),
    clearData(userId) {
      q.clearUserData.run(userId);
      q.clearUserProgress.run(userId);
    },
    revokeAll(userId) {
      q.deleteUserSessions.run(userId);
    },
  };
}

function mapSession(row) {
  let turns = [];
  try {
    turns = JSON.parse(row.turns_json);
  } catch {
    turns = [];
  }
  return {
    id: row.id,
    scenarioId: row.scenario_id,
    scenarioTitle: row.scenario_title,
    level: row.level,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    durationMs: row.duration_ms,
    score: row.score,
    stars: row.stars,
    turns,
  };
}
