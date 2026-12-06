import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';
import { PrismaService } from '../src/prisma/prisma.service';

const scoringTest = process.env.WEBSEC_QA_SCORING === '1' ? it : it.skip;

describe('Platform API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }));
    app.useGlobalInterceptors(new TransformInterceptor());
    await app.init();
  });

  it('serves the API index', () => {
    return request(app.getHttpServer())
      .get('/api/v1')
      .expect(200)
      .expect(({ body }) => {
        expect(body.data).toMatchObject({ platform: 'WebSec CTF API', docs: '/api/v1/docs' });
      });
  });

  it('rejects an unsupported challenge sort field as a client error', () => {
    return request(app.getHttpServer())
      .get('/api/v1/challenges')
      .query({ sortBy: 'unsupported' })
      .expect(400);
  });

  it('requires a session to read personal learning progress', () => {
    return request(app.getHttpServer()).get('/api/v1/knowledge/progress').expect(401);
  });

  it('requires a session to submit a flag', () => {
    return request(app.getHttpServer())
      .post('/api/v1/challenges/hex-telegram/submit')
      .send({ flag: 'WEBSEC{sample}' })
      .expect(401);
  });

  scoringTest('credits a Cryptography solve once and records lesson completion', async () => {
    // This test creates a disposable player and runs only against an explicitly
    // opted-in test database.
    const databaseUrl = app.get(ConfigService).get<string>('DATABASE_URL');
    if (!databaseUrl || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(databaseUrl).hostname)) {
      throw new Error('Set up a seeded local database before running the scoring workflow');
    }

    const http = request(app.getHttpServer());
    const prisma = app.get(PrismaService);
    const username = 'qa_' + randomUUID().replace(/-/g, '').slice(0, 20);
    const credentials = { username, email: username + '@example.com', password: randomUUID() + 'A1!' };
    let userId: string | undefined;
    try {
      const registration = await http.post('/api/v1/auth/register').send(credentials).expect(201);
      userId = registration.body.data.user.id;
      expect(registration.body.data.user.role).toBe('USER');
      await http.post('/api/v1/auth/register').send(credentials).expect(409);
      const login = await http.post('/api/v1/auth/login')
        .send({ identifier: credentials.email, password: credentials.password })
        .expect(200);
      const token = 'Bearer ' + login.body.data.accessToken;
      const lessonSlug = 'crypto-encodings-and-classical-ciphers';
      const lessonRoute = '/api/v1/knowledge/lessons/' + lessonSlug;
      const lesson = await http.get(lessonRoute).set('Authorization', token).expect(200);
      expect(lesson.body.data.isUnlocked).toBe(true);
      expect(lesson.body.data.isCompleted).toBe(false);
      const launch = await http.post('/api/v1/labs/hex-telegram/start').set('Authorization', token).expect(200);
      const archive = launch.body.data.targetUrl.replace('/labs/crypto/', '/api/v1/crypto-labs/');
      const file = await http.get(archive + '/files/telegram.txt')
        .set('Authorization', token).expect(200).buffer(true);
      const source = typeof file.text === 'string' ? file.text : file.body.toString('ascii');
      const flag = Buffer.from(source.trim(), 'hex').toString('ascii');
      expect(flag).toMatch(/^WEBSEC\{/);

      const submit = () => http.post('/api/v1/challenges/hex-telegram/submit')
        .set('Authorization', token).send({ flag }).expect(200);
      const submissions = await Promise.all([submit(), submit()]);
      expect(submissions.map(({ body }) => body.data.pointsAwarded).sort((a, b) => a - b))
        .toEqual([0, lesson.body.data.challenge.points]);
      const profile = await http.get('/api/v1/users/me').set('Authorization', token).expect(200);
      expect(profile.body.data.totalPoints).toBe(lesson.body.data.challenge.points);
      expect(profile.body.data.solvedCount).toBe(1);
      await http.post('/api/v1/knowledge/lessons/' + lesson.body.data.id + '/complete')
        .set('Authorization', token).expect(200);
      const completed = await http.get(lessonRoute).set('Authorization', token).expect(200);
      expect(completed.body.data.isCompleted).toBe(true);
    } finally {
      if (userId) {
        await prisma.$transaction([
          prisma.auditLog.deleteMany({ where: { userId } }),
          prisma.user.deleteMany({ where: { id: userId, username } }),
        ]);
      }
    }
  });

  afterAll(async () => {
    await app.close();
  });
});
