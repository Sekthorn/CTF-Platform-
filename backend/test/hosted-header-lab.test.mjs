import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import { Test } from '@nestjs/testing';
import { createWorker } from '../../infrastructure/lab-worker/worker.mjs';
import { JwtAuthGuard } from '../dist/common/guards/jwt-auth.guard.js';
import { ChallengesController } from '../dist/modules/challenges/challenges.controller.js';
import { ChallengesService } from '../dist/modules/challenges/challenges.service.js';
import { LabsController } from '../dist/modules/labs/labs.controller.js';
import { LabsService } from '../dist/modules/labs/labs.service.js';
import { SubmissionsService } from '../dist/modules/submissions/submissions.service.js';

test('production HTTP header lab session, scoring, isolation and revocation', async (t) => {
  const slug = 'http2-header-semantics-lab';
  const challenge = { id: 'challenge-1', slug, status: 'PUBLISHED', points: 25 };
  const key = randomBytes(32).toString('hex');
  let now = Date.now();
  const worker = createWorker({ controlKey: key, database: ':memory:', now: () => now });
  for (const server of [worker.control, worker.gateway]) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
  }
  t.after(async () => {
    await Promise.all([worker.control, worker.gateway].map(server =>
      new Promise(resolve => server.close(resolve))));
    worker.close();
  });
  const gateway = 'http://127.0.0.1:' + worker.gateway.address().port;
  Object.assign(process.env, { NODE_ENV: 'production', CORS_ORIGIN: 'https://platform.test',
    LAB_PUBLIC_ORIGIN: 'https://headers.test', LAB_CONTROL_KEY: key,
    LAB_CONTROL_ORIGIN: 'http://127.0.0.1:' + worker.control.address().port });

  // Real HTTP controllers and SQLite worker, with test identities and an in-memory scoring fixture.
  const solved = new Set();
  const prisma = {
    challenge: { findFirst: () => challenge },
    user: { findUnique: ({ where }) => ({ id: where.id }), update: () => ({ username: 'student', totalPoints: 25 }) },
    submission: { create: () => ({ id: 'attempt' }) },
    knowledgeLesson: { findUnique: () => null },
    userChallengeProgress: {
      findUnique: ({ where }) => solved.has(where.userId_challengeId.userId) ? { status: 'SOLVED' } : null,
      upsert: ({ create }) => { if (create.status === 'SOLVED') solved.add(create.userId); },
    },
    $transaction: fn => fn(prisma), $queryRaw: () => [],
  };
  const labs = new LabsService(prisma);
  const module = await Test.createTestingModule({
    controllers: [LabsController, ChallengesController],
    providers: [{ provide: LabsService, useValue: labs }, { provide: ChallengesService, useValue: {} },
      { provide: SubmissionsService, useValue: new SubmissionsService(prisma, labs) }],
  }).overrideGuard(JwtAuthGuard).useValue({ canActivate(ctx) {
    const req = ctx.switchToHttp().getRequest();
    req.user = { id: req.headers['x-test-player'] };
    return ['alice', 'bob'].includes(req.user.id);
  } }).compile();
  const app = module.createNestApplication({ logger: false });
  app.setGlobalPrefix('api/v1');
  await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const api = await app.getUrl();
  const base = '/api/v1/labs/' + slug;
  const call = (path, player = 'alice', method = 'GET', body) => fetch(api + path, {
    method, redirect: 'manual', headers: { 'x-test-player': player, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const action = async (name, player) => {
    const res = await call(base + '/' + name, player, name === 'status' ? 'GET' : 'POST');
    assert.equal(res.status, 200);
    return res.json();
  };
  const submit = async (player, flag) => (await call('/api/v1/challenges/' + slug + '/submit', player, 'POST', { flag })).json();
  assert.equal((await action('status')).status, 'NOT_STARTED');
  const [first, duplicate] = await Promise.all([action('start'), action('start')]);
  assert.equal(first.instanceId, duplicate.instanceId);
  assert.equal((await action('status')).targetUrl, first.targetUrl);
  assert.equal(Date.parse((await action('extend')).expiresAt) - Date.parse(first.expiresAt), 900000);
  const link = await call(first.targetUrl);
  assert.equal(link.status, 302);
  const destination = new URL(link.headers.get('location'));
  assert.equal(destination.origin, 'https://headers.test');
  const inspect = () => fetch(gateway + '/api/v1/health', { headers: { Authorization: 'Bearer ' + destination.hash.slice(1) } });
  const inspection = await inspect();
  assert.equal(inspection.status, 200);
  const flag = inspection.headers.get('x-foundations-trace');
  assert.ok(flag);
  assert.equal((await call(first.targetUrl, 'bob')).status, 404);
  await action('start', 'bob');
  assert.equal((await submit('bob', flag)).isCorrect, false);
  assert.equal((await submit('alice', 'WEBSEC{wrong}')).isCorrect, false);
  assert.equal((await submit('alice', flag)).pointsAwarded, 25);
  assert.equal((await submit('alice', flag)).pointsAwarded, 0);
  assert.equal((await action('stop')).status, 'STOPPED');
  assert.equal((await inspect()).status, 404);
  const restarted = await action('start');
  assert.notEqual(restarted.instanceId, first.instanceId);
  assert.equal((await call(first.targetUrl)).status, 404);
  now += 21 * 60_000;
  assert.equal((await action('status')).status, 'EXPIRED');
  assert.equal((await call(restarted.targetUrl)).status, 404);
  assert.equal((await fetch(process.env.LAB_CONTROL_ORIGIN + '/sessions')).status, 403);
  assert.equal((await fetch(gateway + '/sessions')).status, 404);
  process.env.LAB_CONTROL_KEY = randomBytes(32).toString('hex');
  assert.ok((await action('status')).unavailableReason);
  assert.equal((await call(base + '/start', 'alice', 'POST')).status, 503);
});
