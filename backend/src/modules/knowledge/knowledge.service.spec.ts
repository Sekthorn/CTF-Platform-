import { ForbiddenException, NotFoundException } from '@nestjs/common';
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
  const cryptographyGuide = {
    ...foundationsLesson,
    id: 'crypto-guide-1',
    challengeId: 'crypto-challenge-1',
    slug: 'crypto-hashes-and-hmac',
    category: 'cryptography',
    mechanics: 'Public concept text',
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

  it('keeps concept guides locked until solved and renders ConceptGuide view once unlocked', async () => {
    prisma.knowledgeLesson.count.mockResolvedValue(2);
    prisma.knowledgeLesson.findMany.mockResolvedValue([cryptographyGuide, foundationsLesson]);
    prisma.userChallengeProgress.findMany.mockResolvedValue([]);
    prisma.userLessonProgress.findMany.mockResolvedValue([]);
    prisma.knowledgeLesson.findUnique.mockResolvedValue(cryptographyGuide);
    prisma.userChallengeProgress.findUnique.mockResolvedValue(null);

    const catalog = await service.getLessons('player-1', UserRole.USER, {});
    expect(catalog.items[0]).toMatchObject({ isConceptGuide: false, isUnlocked: false });
    expect(catalog.items[1]).toMatchObject({ isConceptGuide: false, isUnlocked: false });

    const lockedDetail = await service.getLessonBySlug('player-1', UserRole.USER, cryptographyGuide.slug);
    expect(lockedDetail).toMatchObject({ isUnlocked: false });
    expect(lockedDetail).not.toHaveProperty('mechanics');

    await expect(service.completeLesson('player-1', cryptographyGuide.id, UserRole.USER))
      .rejects.toThrow(ForbiddenException);

    const progress = await service.getUserProgress('player-1', UserRole.USER);
    expect(progress).toMatchObject({ totalLessons: 2, unlockedCount: 0, solvedChallengesCount: 0 });

    prisma.userChallengeProgress.findUnique.mockResolvedValue({ status: ProgressStatus.SOLVED });
    prisma.userLessonProgress.upsert.mockResolvedValue({ completedAt: new Date() });

    const solvedDetail = await service.getLessonBySlug('player-1', UserRole.USER, cryptographyGuide.slug);
    expect(solvedDetail).toMatchObject({ isConceptGuide: true, isUnlocked: true, mechanics: 'Public concept text' });
    expect(solvedDetail).not.toHaveProperty('attackScenario');
    expect(solvedDetail).not.toHaveProperty('secureCode');

    await expect(service.completeLesson('player-1', cryptographyGuide.id, UserRole.USER))
      .resolves.toMatchObject({ success: true });
  });

  it('preserves publication and solve gating for drafts and other crypto lessons', async () => {
    prisma.knowledgeLesson.findUnique.mockResolvedValue({ ...cryptographyGuide, status: ChallengeStatus.DRAFT });
    await expect(service.getLessonBySlug('player-1', UserRole.USER, cryptographyGuide.slug))
      .rejects.toThrow(NotFoundException);
    await expect(service.completeLesson('player-1', cryptographyGuide.id, UserRole.USER))
      .rejects.toThrow(NotFoundException);
    await expect(service.getLessonBySlug('admin-1', UserRole.ADMIN, cryptographyGuide.slug))
      .resolves.toMatchObject({ isUnlocked: true });

    const walkthrough = { ...cryptographyGuide, slug: 'crypto-hashes-and-hmac-solution' };
    prisma.knowledgeLesson.findUnique.mockResolvedValue(walkthrough);
    prisma.userChallengeProgress.findUnique.mockResolvedValue(null);
    const result = await service.getLessonBySlug('player-1', UserRole.USER, walkthrough.slug);
    expect(result.isUnlocked).toBe(false);
    expect(result).not.toHaveProperty('attackScenario');
  });
});
