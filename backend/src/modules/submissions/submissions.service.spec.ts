import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { ChallengeStatus, LabStatus, ProgressStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { LabsService } from '../labs/labs.service';
import { SubmissionsService } from './submissions.service';

describe('SubmissionsService instance flag verification', () => {
  const flag = 'synthetic-instance-token';
  const flagHash = createHash('sha256').update(flag).digest('hex');
  const player = 'player-a';
  const challenge = {
    id: 'challenge-id',
    slug: 'verification-fixture',
    status: ChallengeStatus.PUBLISHED,
    flags: [],
    points: 50,
  };
  const now = Date.parse('2026-12-06T05:00:00Z');
  const findLab = jest.fn();
  const transaction = jest.fn();
  const prisma = {
    challenge: { findFirst: jest.fn().mockResolvedValue(challenge) },
    user: { findFirst: jest.fn().mockResolvedValue({ id: 'player-b' }) },
    userChallengeProgress: {
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn(),
    },
    labInstance: { findUnique: findLab },
    submission: { create: jest.fn() },
    $transaction: transaction,
  };
  const labs = {
    computePlayerChallengeFlag: jest.fn((userId: string) =>
      userId === player ? { rawFlag: 'player-a-legacy-fixture', flagHash: '' } : { rawFlag: flag, flagHash },
    ),
  };
  const service = new SubmissionsService(
    prisma as unknown as PrismaService, labs as unknown as LabsService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    findLab.mockReset();
    transaction.mockReset();
    jest.spyOn(Date, 'now').mockReturnValue(now);
  });

  afterEach(() => jest.restoreAllMocks());

  it('rejects legacy flag formats before looking up an existing cryptography solve', async () => {
    prisma.challenge.findFirst.mockResolvedValueOnce({ ...challenge, slug: 'roasters-receipts' });

    await expect(service.submitFlag(challenge.id, player, { flag: 'OLD{legacy_fixture}' }))
      .rejects.toThrow(BadRequestException);
    expect(prisma.userChallengeProgress.findUnique).not.toHaveBeenCalled();
    expect(labs.computePlayerChallengeFlag).not.toHaveBeenCalled();
    expect(prisma.submission.create).not.toHaveBeenCalled();
  });

  it('does not validate against a default account when the player has no matching instance', async () => {
    findLab.mockResolvedValue(null);

    await expect(service.submitFlag(challenge.id, player, { flag })).resolves.toMatchObject({ isCorrect: false });
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects the stored instance hash after expiry', async () => {
    findLab.mockResolvedValue({
      id: 'instance-id',
      status: LabStatus.RUNNING,
      expiresAt: new Date(now),
      flag: { flagHash },
    });

    await expect(service.submitFlag(challenge.id, player, { flag })).resolves.toMatchObject({ isCorrect: false });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('accepts an exact active instance hash and marks that hash as used', async () => {
    findLab.mockResolvedValue({
      id: 'instance-id',
      status: LabStatus.RUNNING,
      expiresAt: new Date(now + 60_000),
      flag: { flagHash },
    });
    const tx = {
      $queryRaw: jest.fn(),
      instanceFlag: { updateMany: jest.fn() },
      submission: { create: jest.fn().mockResolvedValue({ id: 'submission-id' }) },
      userChallengeProgress: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn() },
      user: { update: jest.fn().mockResolvedValue({ username: player, totalPoints: 50 }) },
      knowledgeLesson: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    transaction.mockImplementation((run) => run(tx));

    await expect(service.submitFlag(challenge.id, player, { flag })).resolves.toMatchObject({
      isCorrect: true,
      pointsAwarded: 50,
    });
    expect(findLab).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_challengeId: { userId: player, challengeId: challenge.id } },
    }));
    expect(tx.instanceFlag.updateMany).toHaveBeenCalledWith({
      where: { instanceId: 'instance-id', flagHash },
      data: { isUsed: true },
    });
  });

  it('returns an already-recorded solve without adding points when another request finishes first', async () => {
    findLab.mockResolvedValue({
      id: 'instance-id',
      status: LabStatus.RUNNING,
      expiresAt: new Date(now + 60_000),
      flag: { flagHash },
    });
    const solvedAt = new Date(now);
    const tx = {
      $queryRaw: jest.fn(),
      userChallengeProgress: {
        findUnique: jest.fn().mockResolvedValue({ status: ProgressStatus.SOLVED, solvedAt }),
      },
      submission: { create: jest.fn() },
      user: { update: jest.fn() },
      knowledgeLesson: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    transaction.mockImplementation((run) => run(tx));

    await expect(service.submitFlag(challenge.id, player, { flag })).resolves.toMatchObject({
      isCorrect: true,
      alreadySolved: true,
      pointsAwarded: 0,
      solvedAt,
    });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.submission.create).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();
  });
});
