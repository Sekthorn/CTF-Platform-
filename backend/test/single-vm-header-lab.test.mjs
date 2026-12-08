import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { ALL_50_CHALLENGES, CATEGORIES_DATA } from '../dist/prisma/challenges-data.js';
import { ChallengesService } from '../dist/modules/challenges/challenges.service.js';
import { JwtAuthGuard } from '../dist/common/guards/jwt-auth.guard.js';
import { CryptographyLabsController } from '../dist/modules/labs/cryptography-labs.controller.js';
import { getPracticeCase } from '../dist/modules/labs/web-practice-cases.js';
import { LabsController } from '../dist/modules/labs/labs.controller.js';
import { LabsService } from '../dist/modules/labs/labs.service.js';
import { SubmissionsService } from '../dist/modules/submissions/submissions.service.js';

test('production web catalog, player sessions, and scoring', async (t) => {
  process.env.NODE_ENV = 'production';
  process.env.JWT_SECRET = randomUUID();
  for (const key of ['LAB_CONTROL_KEY', 'LAB_PUBLIC_ORIGIN', 'LAB_CONTROL_ORIGIN']) delete process.env[key];
  const db = new PrismaClient();
  t.after(() => db.$disconnect());
  const slug = 'http2-header-semantics-lab';
  await db.category.createMany({ data: CATEGORIES_DATA });
  const categories = await db.category.findMany();
  const categoryIds = new Map(categories.map(category => [category.slug, category.id]));
  await db.challenge.createMany({ data: ALL_50_CHALLENGES.map(item => ({
    slug: item.slug, title: item.title, description: item.description, instructions: item.instructions,
    difficulty: item.difficulty, points: item.points, status: item.status, categoryId: categoryIds.get(item.categorySlug),
  })) });
  const challenge = await db.challenge.findUniqueOrThrow({ where: { slug } });
  const players = await Promise.all(['alice', 'bob'].map(username => db.user.create({ data: {
    username, email: username + '@example.test', passwordHash: 'unused',
  } })));
  const [alice, bob] = players.map(user => user.id);
  const labs = new LabsService(db);
  const module = await Test.createTestingModule({
    controllers: [LabsController, CryptographyLabsController], providers: [{ provide: LabsService, useValue: labs }],
  }).overrideGuard(JwtAuthGuard).useValue({ canActivate(ctx) {
    const req = ctx.switchToHttp().getRequest();
    req.user = { id: req.headers['x-test-player'] };
    return [alice, bob].includes(req.user.id);
  } }).compile();
  const app = module.createNestApplication({ logger: false });
  app.setGlobalPrefix('api/v1');
  await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const origin = await app.getUrl();
  const call = (path, player = alice, method = 'GET') => fetch(origin + path, {
    method, headers: { 'x-test-player': player },
  });
  const action = async (name) => {
    const response = await call('/api/v1/labs/' + challenge.id + '/' + name, alice, name === 'status' ? 'GET' : 'POST');
    assert.equal(response.status, 200);
    return response.json();
  };
  const submit = new SubmissionsService(db, labs);
  // A development session from a restored database can be replaced on first start.
  await db.labInstance.create({ data: { userId: alice, challengeId: challenge.id, targetUrl: '/api/v1/targets/old',
    status: 'RUNNING', expiresAt: new Date(Date.now() + 60000) } });
  assert.equal((await action('status')).status, 'NOT_STARTED');
  const [first, same] = await Promise.all([action('start'), action('start')]);
  assert.equal(first.targetUrl, same.targetUrl);
  assert.equal((await action('status')).targetUrl, first.targetUrl);
  assert.equal(Date.parse((await action('extend')).expiresAt) - Date.parse(first.expiresAt), 900000);
  const page = await call(first.targetUrl);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /HTTP header inspection/);
  const flag = page.headers.get('x-foundations-trace');
  assert.match(flag, /^WEBSEC\{header_[a-f0-9]+\}$/);
  assert.equal((await call(first.targetUrl, bob)).status, 404);
  assert.equal((await submit.submitFlag(slug, bob, { flag })).isCorrect, false);
  await action('stop');
  assert.equal((await call(first.targetUrl)).status, 404);
  assert.equal((await submit.submitFlag(slug, alice, { flag })).isCorrect, false);
  const second = await action('start');
  assert.notEqual(second.targetUrl, first.targetUrl);
  assert.equal((await call(first.targetUrl)).status, 404);
  const newFlag = (await call(second.targetUrl)).headers.get('x-foundations-trace');
  assert.notEqual(newFlag, flag);
  assert.equal((await submit.submitFlag(slug, alice, { flag: newFlag })).pointsAwarded, 25);
  await db.labInstance.update({ where: { id: second.instanceId }, data: { expiresAt: new Date(0) } });
  assert.equal((await action('status')).status, 'EXPIRED');
  assert.equal((await call(second.targetUrl)).status, 404);

  const catalog = new ChallengesService(db);
  const seen = new Set();
  const playable = new Set();
  let pageNumber = 1;
  let result;
  do {
    result = await catalog.findAll({ page: pageNumber++, limit: 25 });
    for (const item of result.items) {
      seen.add(item.slug);
      const details = await catalog.findBySlug(item.slug);
      assert.equal(details.labTarget, item.labTarget, item.slug);
      const base = '/api/v1/labs/' + item.slug;
      const status = await (await call(base + '/status')).json();
      const start = await call(base + '/start', alice, 'POST');
      assert.notEqual(item.labTarget, 'preview', item.slug);
      playable.add(item.slug);
      assert.equal(status.unavailableReason, undefined, item.slug);
      assert.equal(start.status, 200, item.slug);
      const { targetUrl } = await start.json();
      const practice = item.labTarget === 'web-practice';
      if (practice) assert.match(targetUrl, /^\/labs\/web\//);
      const endpoint = practice ? targetUrl.replace('/labs/web/', '/api/v1/crypto-labs/') : targetUrl;
      const opened = await call(endpoint);
      assert.equal(opened.status, 200, item.slug);
      assert.equal((await call(endpoint, bob)).status, 404, item.slug);
      if (practice) {
        const archive = await opened.json();
        assert.equal(archive.slug, item.slug);
        assert.deepEqual(archive.files, ['audit-records.json']);
        const fileEndpoint = endpoint + '/files/' + archive.files[0];
        const checkpoint = (answer, player = alice) => fetch(origin + endpoint + '/checkpoint', {
          method: 'POST', headers: { 'x-test-player': player, 'Content-Type': 'application/json' },
          body: JSON.stringify({ answer }),
        });
        const evidence = await (await call(fileEndpoint)).json();
        assert.equal(evidence.records.length, 4);
        const [first, second] = getPracticeCase(item.slug).checks;
        const candidates = evidence.records.filter(r => r.observations[first[1]] === first[2]);
        assert.equal(candidates.length, 2);
        const both = candidates.find(r => r.observations[second[1]] === second[2]);
        const partial = candidates.find(r => r.observations[second[1]] === second[3]);
        const answer = [both.id, partial.id].join(', ');
        assert.deepEqual(await (await checkpoint('wrong')).json(), { correct: false });
        assert.equal((await checkpoint(answer, bob)).status, 404);
        assert.equal((await call(fileEndpoint, bob)).status, 404);
        const result = await (await checkpoint(answer)).json();
        assert.equal(result.correct, true);
        assert.match(result.flag, /^WEBSEC\{review_[a-f0-9]+\}$/);
        assert.equal((await submit.submitFlag(item.slug, bob, { flag: result.flag })).isCorrect, false);
        assert.equal((await submit.submitFlag(item.slug, alice, { flag: result.flag })).pointsAwarded, item.points);
      }
      if (item.labTarget === 'template-review') {
        assert.match(details.instructions, /choose a repair/);
        assert.doesNotMatch(await opened.text(), /WEBSEC\{/);
        const wrong = await call(targetUrl + '?line=1&repair=trim');
        assert.doesNotMatch(await wrong.text(), /WEBSEC\{/);
        const correct = await call(targetUrl + '?line=3&repair=binding');
        const answer = (await correct.text()).match(/WEBSEC\{review_[a-f0-9]+\}/)?.[0];
        assert.ok(answer);
        assert.equal((await submit.submitFlag(item.slug, bob, { flag: answer })).isCorrect, false);
        assert.equal((await submit.submitFlag(item.slug, alice, { flag: answer })).pointsAwarded, item.points);
      }
      assert.equal((await call(base + '/stop', alice, 'POST')).status, 200);
      assert.equal((await call(endpoint)).status, 404, item.slug);
    }
  } while (pageNumber <= result.pagination.totalPages);
  assert.deepEqual(seen, new Set(ALL_50_CHALLENGES.filter(c => c.status === 'PUBLISHED').map(c => c.slug)));
  assert.ok(playable.has('http2-header-semantics-lab'));
  assert.ok(playable.has('jinja2-ssti-secret-leak'));
  // The shared archive API still serves cryptography sessions created on the original route.
  await db.challenge.create({ data: {
    slug: 'hex-telegram', title: 'Hex Telegram', categoryId: challenge.categoryId, status: 'PUBLISHED',
    description: 'Decode a telegram', instructions: 'Read the file', difficulty: 'BEGINNER', points: 10,
  } });
  const cryptoStart = await call('/api/v1/labs/hex-telegram/start', alice, 'POST');
  assert.equal(cryptoStart.status, 200);
  const { targetUrl: cryptoUrl } = await cryptoStart.json();
  assert.match(cryptoUrl, /^\/labs\/crypto\//);
  const cryptoApi = cryptoUrl.replace('/labs/crypto/', '/api/v1/crypto-labs/');
  assert.deepEqual((await (await call(cryptoApi)).json()).files, ['telegram.txt']);
  const telegram = await (await call(cryptoApi + '/files/telegram.txt')).text();
  const decoded = Buffer.from(telegram.trim(), 'hex').toString();
  assert.equal((await submit.submitFlag('hex-telegram', alice, { flag: decoded })).pointsAwarded, 10);

});
