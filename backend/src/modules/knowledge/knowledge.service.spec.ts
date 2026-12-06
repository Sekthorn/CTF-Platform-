import { ForbiddenException } from '@nestjs/common';
import {
  ChallengeDifficulty,
  ChallengeStatus,
  ProgressStatus,
  UserRole,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { KnowledgeService } from './knowledge.service';

describe('KnowledgeService lesson unlock gating', () => {
  const foundationsLesson = {
    id: 'lesson-foundations-1',
    challengeId: 'challenge-foundations-1',
    title: 'HTTP Semantics',
    slug: 'foundations-http-semantics-wire',
    description: 'Learn HTTP request and response framing.',
    category: 'Foundations',
    difficulty: ChallengeDifficulty.BEGINNER,
    owaspReference: 'OWASP A00',
    cweReference: 'CWE-444',
    cvssScore: 5.3,
    status: ChallengeStatus.PUBLISHED,
    overview: 'Overview',
    rootCause: 'Secret root cause',
    attackScenario: 'Secret attack',
    securityImpact: 'Impact',
    prevention: 'Prevention',
    vulnerableCode: 'bad()',
    secureCode: 'good()',
    codeLanguage: 'ts',
    realWorldExample: 'Example',
    referencesJson: '[]',
    keyTakeaways: 'Takeaways',
    createdAt: new Date('2026-12-06T00:00:00Z'),
    updatedAt: new Date('2026-12-06T00:00:00Z'),
    challenge: {
      id: 'challenge-foundations-1',
      title: 'HTTP Wire Lab',
      slug: 'http-wire-lab',
      points: 25,
      difficulty: ChallengeDifficulty.BEGINNER,
      description: 'Lab description',
    },
    userProgress: [],
  };

  const prisma = {
    knowledgeLesson: {
      count: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    userChallengeProgress: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    userLessonProgress: {
      findMany: jest.fn(),
      upsert: jest.fn(),
    },
  };

  const service = new KnowledgeService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('keeps Foundations lessons locked in getLessons until the linked challenge is solved', async () => {
    prisma.knowledgeLesson.count.mockResolvedValue(1);
    prisma.knowledgeLesson.findMany.mockResolvedValue([foundationsLesson]);
    prisma.userChallengeProgress.findMany.mockResolvedValue([]);

    const result = await service.getLessons('player-1', UserRole.USER, {});

    expect(result.items).toHaveLength(1);
    expect(result.items[0].isUnlocked).toBe(false);
  });

  it('unlocks lessons in getLessons when the linked challenge is solved or user is ADMIN', async () => {
    prisma.knowledgeLesson.count.mockResolvedValue(1);
    prisma.knowledgeLesson.findMany.mockResolvedValue([foundationsLesson]);
    prisma.userChallengeProgress.findMany.mockResolvedValueOnce([
      { challengeId: foundationsLesson.challengeId },
    ]);

    const solvedResult = await service.getLessons('player-1', UserRole.USER, {});
    expect(solvedResult.items[0].isUnlocked).toBe(true);

    prisma.userChallengeProgress.findMany.mockResolvedValueOnce([]);
    const adminResult = await service.getLessons('admin-1', UserRole.ADMIN, {});
    expect(adminResult.items[0].isUnlocked).toBe(true);
  });

  it('reports 0 unlocked lessons in getUserProgress when 0 challenges are solved', async () => {
    prisma.knowledgeLesson.count.mockResolvedValue(1);
    prisma.userLessonProgress.findMany.mockResolvedValue([]);
    prisma.userChallengeProgress.findMany.mockResolvedValue([]);
    prisma.knowledgeLesson.findMany.mockResolvedValue([
      {
        id: foundationsLesson.id,
        category: foundationsLesson.category,
        challengeId: foundationsLesson.challengeId,
      },
    ]);

    const progress = await service.getUserProgress('player-1', UserRole.USER);

    expect(progress.totalLessons).toBe(1);
    expect(progress.unlockedCount).toBe(0);
    expect(progress.categories[0].unlocked).toBe(0);
  });

  it('withholds locked lesson details in getLessonBySlug and blocks completing a locked lesson', async () => {
    prisma.knowledgeLesson.findUnique.mockResolvedValue(foundationsLesson);
    prisma.userChallengeProgress.findUnique.mockResolvedValue(null);

    const detail = await service.getLessonBySlug(
      'player-1',
      UserRole.USER,
      foundationsLesson.slug,
    );
    expect(detail.isUnlocked).toBe(false);
    expect(detail).not.toHaveProperty('attackScenario');

    await expect(
      service.completeLesson('player-1', foundationsLesson.id, UserRole.USER),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.userLessonProgress.upsert).not.toHaveBeenCalled();

    prisma.userChallengeProgress.findUnique.mockResolvedValue({
      status: ProgressStatus.SOLVED,
    });
    const unlockedDetail = await service.getLessonBySlug(
      'player-1',
      UserRole.USER,
      foundationsLesson.slug,
    );
    expect(unlockedDetail.isUnlocked).toBe(true);
  });
});
