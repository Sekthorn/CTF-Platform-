import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';

const slug = 'http2-header-semantics-lab';
const page = readFileSync(new URL('./index.html', import.meta.url));
const script = readFileSync(new URL('./session.js', import.meta.url));
const digest = (value) => createHash('sha256').update(value).digest();

function reply(res, status, body, type = 'application/json') {
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
  });
  res.end(body);
}

export function createWorker({ database, controlKey, now = Date.now }) {
  if (!controlKey || controlKey.length < 32) throw new Error('Set a dedicated worker control key of at least 32 characters.');
  const db = new DatabaseSync(database);
  db.exec(`CREATE TABLE IF NOT EXISTS sessions (
    player TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL, token TEXT UNIQUE NOT NULL,
    flag TEXT NOT NULL, started INTEGER NOT NULL, expires INTEGER NOT NULL, stopped INTEGER NOT NULL
  )`);
  const lookup = db.prepare('SELECT * FROM sessions WHERE player = ?');
  const byToken = db.prepare('SELECT flag FROM sessions WHERE token = ? AND stopped = 0 AND expires > ?');
  const save = db.prepare(`INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, 0)
    ON CONFLICT(player) DO UPDATE SET id=excluded.id, token=excluded.token, flag=excluded.flag,
    started=excluded.started, expires=excluded.expires, stopped=0`);
  const extend = db.prepare('UPDATE sessions SET expires = expires + 900000 WHERE player = ?');
  const stop = db.prepare('UPDATE sessions SET stopped = 1 WHERE player = ?');
  const cleanup = db.prepare('DELETE FROM sessions WHERE expires < ?');
  const cleanupTimer = setInterval(() => cleanup.run(now() - 86400000), 3600000);
  cleanupTimer.unref();

  function status(row, time) {
    if (!row) return 'NOT_STARTED';
    if (row.stopped) return 'STOPPED';
    return row.expires <= time ? 'EXPIRED' : 'RUNNING';
  }

  const control = createServer(async (req, res) => {
    if (!timingSafeEqual(digest(req.headers.authorization || ''), digest('Bearer ' + controlKey))) {
      return reply(res, 403, '{}');
    }
    if (req.method !== 'POST' || req.url !== '/sessions') return reply(res, 404, '{}');
    try {
      let body = '';
      for await (const chunk of req) {
        if (body.length + chunk.length > 4096) return reply(res, 413, '{}');
        body += chunk.toString();
      }
      const { player, challenge, action, flag } = JSON.parse(body);
      if (challenge !== slug || typeof player !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(player)) {
        return reply(res, 400, '{}');
      }
      const time = now();
      let row = lookup.get(player);
      const running = status(row, time) === 'RUNNING';
      switch (action) {
        case 'start':
          if (!running) save.run(player, randomUUID(), randomBytes(32).toString('hex'),
            'WEBSEC{header_' + randomBytes(24).toString('hex') + '}', time, time + 20 * 60000);
          break;
        case 'stop':
          if (running) stop.run(player);
          break;
        case 'extend':
          if (!running) return reply(res, 409, '{}');
          extend.run(player);
          break;
        case 'verify':
          return reply(res, 200, JSON.stringify({ correct: running && typeof flag === 'string' &&
            timingSafeEqual(digest(flag), digest(row.flag)) }));
        case 'status':
          break;
        default:
          return reply(res, 400, '{}');
      }
      row = lookup.get(player);
      const state = status(row, time);
      reply(res, 200, JSON.stringify({ status: state, instanceId: row?.id ?? null,
        startedAt: row?.started ?? null, expiresAt: row?.expires ?? null,
        token: state === 'RUNNING' ? row.token : null }));
    } catch (err) {
      reply(res, err instanceof SyntaxError ? 400 : 500, '{}');
    }
  });
  const gateway = createServer((req, res) => {
    if (!['GET', 'HEAD'].includes(req.method)) return reply(res, 405, '{}');
    if (req.url === '/') return reply(res, 200, page, 'text/html; charset=utf-8');
    if (req.url === '/session.js') return reply(res, 200, script, 'text/javascript');
    if (req.url !== '/api/v1/health') return reply(res, 404, '{}');
    const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')?.[1];
    const session = token && byToken.get(token, now());
    if (!session) return reply(res, 404, '{}');
    res.setHeader('X-Foundations-Trace', session.flag);
    return reply(res, 200, '{"status":"ok"}');
  });
  return { control, gateway, close() { clearInterval(cleanupTimer); db.close(); } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const worker = createWorker({ database: '/data/sessions.sqlite', controlKey: process.env.LAB_CONTROL_KEY });
  worker.control.listen(9081, '0.0.0.0');
  worker.gateway.listen(9080, '0.0.0.0');
}
