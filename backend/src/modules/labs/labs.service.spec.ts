import { ChallengeDifficulty, LabStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { LabsService } from './labs.service';

describe('LabsService.getStatus', () => {
  const challenge = { id: 'challenge-id', slug: 'fixture', status: 'PUBLISHED' };
  const now = new Date('2026-12-06T05:00:00Z');
  const lab = {
    id: 'instance-id',
    status: LabStatus.RUNNING,
    targetUrl: '/api/v1/targets/instance-id',
    startedAt: now,
  };
  const findUnique = jest.fn();
  const prisma = {
    challenge: { findFirst: jest.fn().mockResolvedValue(challenge) },
    labInstance: { findUnique, upsert: jest.fn(), update: jest.fn() },
    instanceFlag: { upsert: jest.fn() },
  };
  const service = new LabsService(prisma as unknown as PrismaService);

  beforeEach(() => {
    findUnique.mockReset();
    jest.spyOn(Date, 'now').mockReturnValue(now.getTime());
  });

  afterEach(() => {
    jest.restoreAllMocks();
    expect(prisma.labInstance.upsert).not.toHaveBeenCalled();
    expect(prisma.labInstance.update).not.toHaveBeenCalled();
    expect(prisma.instanceFlag.upsert).not.toHaveBeenCalled();
  });

  it('returns offline for a player without a lab and scopes the lookup to that player', async () => {
    findUnique.mockResolvedValue(null);

    await expect(service.getStatus('player-a', challenge.slug)).resolves.toMatchObject({
      status: LabStatus.NOT_STARTED,
      instanceId: null,
      targetUrl: null,
      secondsRemaining: 0,
    });
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_challengeId: { userId: 'player-a', challengeId: challenge.id } },
    }));
  });

  it.each([
    [120_100, LabStatus.RUNNING, 121, lab.targetUrl],
    [0, LabStatus.EXPIRED, 0, null],
    [-1000, LabStatus.EXPIRED, 0, null],
  ])('derives status from the stored expiration (%i ms)', async (offset, status, secondsRemaining, targetUrl) => {
    findUnique.mockResolvedValue({ ...lab, expiresAt: new Date(now.getTime() + offset) });

    await expect(service.getStatus('player-a', challenge.id)).resolves.toMatchObject({
      status, secondsRemaining, targetUrl,
    });
  });
});

describe('Integrated lab revocation', () => {
  const challenge = { id: 'challenge-id', slug: 'fixture', status: 'PUBLISHED' };
  const id = '00000000-0000-4000-8000-000000000001';
  const prisma = {
    challenge: { findFirst: jest.fn() },
    labInstance: { findUnique: jest.fn(), updateMany: jest.fn() },
  };
  const service = new LabsService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.challenge.findFirst.mockResolvedValue(challenge);
  });

  it('revokes the authenticated player’s running instance', async () => {
    prisma.labInstance.findUnique.mockResolvedValue({
      id,
      status: LabStatus.RUNNING,
      expiresAt: new Date(Date.now() + 60_000),
    });
    prisma.labInstance.updateMany.mockResolvedValue({ count: 1 });

    await expect(service.stopLab('player-a', challenge.slug)).resolves.toMatchObject({
      success: true,
      status: LabStatus.STOPPED,
    });
    expect(prisma.labInstance.updateMany).toHaveBeenCalledWith({
      where: {
        id,
        userId: 'player-a',
        challengeId: challenge.id,
        status: LabStatus.RUNNING,
        expiresAt: { gt: expect.any(Date) },
      },
      data: { status: LabStatus.STOPPED, stoppedAt: expect.any(Date) },
    });
  });

  it('makes no changes when a player has no running instance', async () => {
    prisma.labInstance.findUnique.mockResolvedValue(null);
    await expect(service.stopLab('player-a', challenge.slug)).resolves.toMatchObject({
      status: LabStatus.NOT_STARTED,
    });
    expect(prisma.labInstance.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    [LabStatus.STOPPED, 60_000],
    [LabStatus.RUNNING, -1000],
  ])('rejects access to an inactive instance URL (%s)', async (status, offset) => {
    prisma.labInstance.findUnique.mockResolvedValue({
      id,
      status,
      expiresAt: new Date(Date.now() + offset),
    });
    await expect(service.resolveTargetContext(id)).resolves.toBeNull();
    expect(prisma.challenge.findFirst).not.toHaveBeenCalled();
  });
});

describe('Integrated lab time limits', () => {
  const now = Date.parse('2026-12-06T05:00:00Z');
  const challenge = { id: 'challenge-id', slug: 'fixture', status: 'PUBLISHED' };
  const id = '00000000-0000-4000-8000-000000000001';
  const prisma = {
    challenge: { findFirst: jest.fn() },
    user: { findUnique: jest.fn() },
    labInstance: { findUnique: jest.fn(), upsert: jest.fn(), update: jest.fn() },
    instanceFlag: { upsert: jest.fn() },
  };
  const service = new LabsService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(now);
    jest.spyOn(service, 'computePlayerChallengeFlag').mockReturnValue({
      rawFlag: 'fixture-token',
      flagHash: 'fixture-hash',
    });
    prisma.user.findUnique.mockResolvedValue({ id: 'player-a' });
    prisma.labInstance.findUnique.mockResolvedValue(null);
    prisma.labInstance.upsert.mockImplementation(async ({ create }) => ({ ...create, id }));
  });

  afterEach(() => jest.restoreAllMocks());

  it.each([
    [ChallengeDifficulty.BEGINNER, 20],
    [ChallengeDifficulty.EASY, 30],
    [ChallengeDifficulty.MEDIUM, 45],
    [ChallengeDifficulty.HARD, 60],
    [ChallengeDifficulty.EXPERT, 60],
  ])('limits a new %s session to %i minutes', async (difficulty, minutes) => {
    prisma.challenge.findFirst.mockResolvedValue({ ...challenge, difficulty });
    const expiresAt = new Date(now + minutes * 60_000);
    await expect(service.startLab('player-a', challenge.slug)).resolves.toMatchObject({
      expiresAt,
      secondsRemaining: minutes * 60,
    });
    expect(prisma.labInstance.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ expiresAt, startedAt: new Date(now) }),
      update: expect.objectContaining({ expiresAt, startedAt: new Date(now), stoppedAt: null }),
    }));
  });

  it('does not renew the deadline when a player requests the same active session again', async () => {
    prisma.challenge.findFirst.mockResolvedValue({ ...challenge, difficulty: ChallengeDifficulty.HARD });
    const expiresAt = new Date(now + 90_000);
    prisma.labInstance.findUnique.mockResolvedValue({
      id,
      status: LabStatus.RUNNING,
      expiresAt,
      targetUrl: '/api/v1/targets/' + id,
    });

    await expect(service.startLab('player-a', challenge.slug)).resolves.toMatchObject({
      instanceId: id,
      expiresAt,
      secondsRemaining: 90,
    });
    expect(prisma.labInstance.upsert).not.toHaveBeenCalled();
    expect(prisma.instanceFlag.upsert).not.toHaveBeenCalled();
  });
});

describe('Integrated lab extension', () => {
  const now = Date.parse('2026-12-06T05:00:00Z');
  const challenge = { id: 'challenge-id', slug: 'fixture', status: 'PUBLISHED' };
  const id = '00000000-0000-4000-8000-000000000001';
  const prisma = {
    challenge: { findFirst: jest.fn() },
    labInstance: { findUnique: jest.fn(), updateMany: jest.fn() },
  };
  const service = new LabsService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(now);
    prisma.challenge.findFirst.mockResolvedValue(challenge);
  });

  afterEach(() => jest.restoreAllMocks());

  it('extends an active running lab session by 15 minutes', async () => {
    const initialExpires = new Date(now + 600_000);
    const expectedExpires = new Date(initialExpires.getTime() + 15 * 60_000);
    prisma.labInstance.findUnique.mockResolvedValue({
      id,
      status: LabStatus.RUNNING,
      targetUrl: `/api/v1/targets/${id}`,
      startedAt: new Date(now - 600_000),
      expiresAt: initialExpires,
    });
    prisma.labInstance.updateMany.mockResolvedValue({ count: 1 });

    await expect(service.extendLab('player-a', challenge.slug)).resolves.toMatchObject({
      instanceId: id,
      status: LabStatus.RUNNING,
      expiresAt: expectedExpires,
      secondsRemaining: 1500,
    });
    expect(prisma.labInstance.updateMany).toHaveBeenCalledWith({
      where: {
        id,
        userId: 'player-a',
        challengeId: challenge.id,
        status: LabStatus.RUNNING,
        expiresAt: { gt: new Date(now) },
      },
      data: { expiresAt: expectedExpires },
    });
  });

  it('rejects extending a stopped or expired lab session', async () => {
    prisma.labInstance.findUnique.mockResolvedValue({
      id,
      status: LabStatus.STOPPED,
      targetUrl: `/api/v1/targets/${id}`,
      startedAt: new Date(now - 600_000),
      expiresAt: new Date(now + 600_000),
    });

    await expect(service.extendLab('player-a', challenge.slug)).rejects.toThrow(
      'Cannot extend an inactive or expired lab instance',
    );
    expect(prisma.labInstance.updateMany).not.toHaveBeenCalled();
  });
});
