import { BadRequestException, Injectable, NotFoundException, Logger, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ChallengeDifficulty, ChallengeStatus, LabStatus } from '@prisma/client';
import { STATIC_CHALLENGE_FLAGS } from '../submissions/static-flags-catalog';
import * as crypto from 'crypto';
import { promisify } from 'node:util';
import { getCryptographyPuzzle, matchesCryptographyAnswer } from './cryptography-puzzles';
import type { PuzzleDefinition, PuzzleInput, PuzzlePackage } from './crypto-puzzle-utils';
import { canonicalCryptographySlug } from './crypto-challenge-slugs';
import { HEADER_LAB, hostedDestination, hostedSession } from './hosted-header-lab';
import { getPracticeCase } from './web-practice-cases';
import { WEB_PRACTICE_PATH, practiceArchive } from './web-practice-archive';
import { labTarget, webSessionPath } from './lab-target';

export interface LabInstanceResponse {
  instanceId: string;
  challengeId: string;
  challengeSlug: string;
  targetUrl: string;
  status: LabStatus;
  startedAt: Date | null;
  expiresAt: Date | null;
  secondsRemaining: number;
}

type LabStatusResponse = Omit<LabInstanceResponse, 'instanceId' | 'targetUrl'> & {
  instanceId: string | null;
  targetUrl: string | null;
  unavailableReason?: string;
};

function unavailableReason(slug: string) {
  return slug === HEADER_LAB
    ? 'The HTTP header lab worker configuration is incomplete. Contact the platform administrator.'
    : 'A hosted instance is not available for this challenge.';
}
const EXTENSION_MINUTES = 15;
const generateKeyPair = promisify(crypto.generateKeyPair);

const SESSION_MINUTES: Record<ChallengeDifficulty, number> = {
  BEGINNER: 20,
  EASY: 30,
  MEDIUM: 45,
  HARD: 60,
  EXPERT: 60,
};

@Injectable()
export class LabsService {
  private readonly logger = new Logger(LabsService.name);

  // In-memory active flag registry: instanceId -> rawFlag
  // Keeps plaintext flags in process memory for dynamic injection into target responses.
  // Never stored in plaintext in the database or exposed in public API outputs.
  private readonly activeInstanceFlags = new Map<string, string>();

  constructor(private readonly prisma: PrismaService) {}

  private getLabSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new ServiceUnavailableException('Lab sessions require a configured server secret.');
    return secret;
  }

  /**
   * Deterministic Per-Player Dynamic Flag Generator
   * Generates a unique, non-guessable flag bound strictly to (userId, challengeSlug).
   * Refreshing the page, restarting the server, or re-running tests NEVER changes this flag.
   */
  computePlayerChallengeFlag(
    userId: string,
    challengeSlug: string,
  ): { rawFlag: string; flagHash: string } {
    const isCryptography = Boolean(getCryptographyPuzzle(challengeSlug));
    // If an official canonical challenge flag exists, use it so target response matches lesson guidance!
    if (!isCryptography && STATIC_CHALLENGE_FLAGS[challengeSlug]) {
      const canonicalFlag = STATIC_CHALLENGE_FLAGS[challengeSlug];
      const flagHash = crypto
        .createHash('sha256')
        .update(canonicalFlag.trim())
        .digest('hex');
      return { rawFlag: canonicalFlag, flagHash };
    }

    const secretKey = isCryptography
      ? this.getLabSecret()
      : process.env.JWT_SECRET || 'websec_ctf_platform_secret_key_2026';
    const cleanSlug = canonicalCryptographySlug(challengeSlug).replace(/-/g, '_').toLowerCase();

    // Deterministic HMAC derived from user ID + clean challenge slug
    const entropy = crypto
      .createHmac('sha256', secretKey)
      .update(isCryptography ? `websec:crypto-flag:v1:${userId}:${cleanSlug}` : `${userId}:${cleanSlug}`)
      .digest('hex')
      .substring(0, 16);

    const rawFlag = `WEBSEC{${cleanSlug}_${entropy}}`;
    const flagHash = crypto
      .createHash('sha256')
      .update(rawFlag.trim())
      .digest('hex');

    return { rawFlag, flagHash };
  }

  /** Reuse an active integrated session without moving its deadline. */
  async getOrCreatePlayerTarget(
    userId: string,
    challengeIdOrSlug: string,
  ): Promise<LabInstanceResponse> {
    const challenge = await this.prisma.challenge.findFirst({
      where: {
        OR: [{ id: challengeIdOrSlug }, { slug: canonicalCryptographySlug(challengeIdOrSlug) }],
      },
      include: { category: true },
    });

    if (!challenge) {
      throw new NotFoundException(`Challenge '${challengeIdOrSlug}' not found`);
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true },
    });

    if (!user) {
      throw new NotFoundException(`User with ID '${userId}' not found`);
    }

    const target = labTarget(challenge.slug, challenge.status);
    if (target === 'preview') throw new ServiceUnavailableException(unavailableReason(challenge.slug));
    if (target === 'worker') return hostedSession(user.id, challenge, 'start');
    if (target !== 'local') {
      return this.startPlatformSession(user.id, challenge, webSessionPath(target) ?? '/labs/crypto');
    }

    const where = {
      userId_challengeId: { userId: user.id, challengeId: challenge.id },
    };
    const existing = await this.prisma.labInstance.findUnique({ where });
    const now = Date.now();
    if (existing?.status === LabStatus.RUNNING && existing.targetUrl && existing.expiresAt.getTime() > now) {
      return {
        instanceId: existing.id,
        challengeId: challenge.id,
        challengeSlug: challenge.slug,
        targetUrl: existing.targetUrl,
        status: LabStatus.RUNNING,
        startedAt: existing.startedAt,
        expiresAt: existing.expiresAt,
        secondsRemaining: Math.ceil((existing.expiresAt.getTime() - now) / 1000),
      };
    }

    const { rawFlag, flagHash } = this.computePlayerChallengeFlag(user.id, challenge.slug);
    const startedAt = new Date(now);
    const expiresAt = new Date(now + SESSION_MINUTES[challenge.difficulty] * 60_000);

    const lab = await this.prisma.labInstance.upsert({
      where,
      update: {
        status: LabStatus.RUNNING,
        startedAt,
        expiresAt,
        stoppedAt: null,
      },
      create: {
        userId: user.id,
        challengeId: challenge.id,
        status: LabStatus.RUNNING,
        startedAt,
        expiresAt,
        targetUrl: '',
      },
    });

    // Opaque target URL with instance ID (NO username in URL)
    const targetUrl = `/api/v1/targets/${lab.id}`;
    if (lab.targetUrl !== targetUrl) {
      await this.prisma.labInstance.update({
        where: { id: lab.id },
        data: { targetUrl },
      });
    }

    // Ensure instance flag is recorded in database
    await this.prisma.instanceFlag.upsert({
      where: { instanceId: lab.id },
      update: { flagHash, isUsed: false },
      create: { instanceId: lab.id, flagHash, isUsed: false },
    });

    this.activeInstanceFlags.set(lab.id, rawFlag);

    return {
      instanceId: lab.id,
      challengeId: challenge.id,
      challengeSlug: challenge.slug,
      targetUrl,
      status: LabStatus.RUNNING,
      startedAt: lab.startedAt,
      expiresAt: lab.expiresAt,
      secondsRemaining: Math.max(0, Math.ceil((lab.expiresAt.getTime() - Date.now()) / 1000)),
    };
  }

  /**
   * Compatibility wrapper for startLab:
   * Returns running target immediately without provisioning delays.
   */
  async startLab(
    userId: string,
    challengeId: string,
  ): Promise<LabInstanceResponse> {
    return this.getOrCreatePlayerTarget(userId, challengeId);
  }

  private async startPlatformSession(
    userId: string,
    challenge: { id: string; slug: string; difficulty: ChallengeDifficulty },
    base: string,
  ): Promise<LabInstanceResponse> {
    this.getLabSecret();
    const startedAt = new Date();
    const expiresAt = new Date(startedAt.getTime() + SESSION_MINUTES[challenge.difficulty] * 60_000);
    const challengeId = challenge.id;
    const where = { userId_challengeId: { userId, challengeId } };
    const newSession = { status: LabStatus.RUNNING, startedAt, expiresAt, stoppedAt: null };
    const id = crypto.randomUUID();
    const run = crypto.randomUUID();
    const targetPath = (instanceId: string) => `${base}/${instanceId}/${run}`;
    await this.prisma.labInstance.createMany({
      data: { id, userId, challengeId, ...newSession, targetUrl: targetPath(id) },
      skipDuplicates: true,
    });
    let lab = await this.prisma.labInstance.findUniqueOrThrow({ where });
    const prefix = `${base}/${lab.id}/`;
    if (lab.status !== LabStatus.RUNNING || lab.expiresAt <= startedAt || !lab.targetUrl.startsWith(prefix)) {
      const previousUrl = lab.targetUrl;
      await this.prisma.labInstance.updateMany({
        where: {
          id: lab.id,
          OR: [{ status: { not: LabStatus.RUNNING } }, { expiresAt: { lte: startedAt } },
            { NOT: { targetUrl: { startsWith: prefix } } }],
        },
        data: { ...newSession, targetUrl: targetPath(lab.id) },
      });
      lab = await this.prisma.labInstance.findUniqueOrThrow({ where });
      if (challenge.slug === 'envelope-locker' && previousUrl !== lab.targetUrl && previousUrl.startsWith('/labs/crypto/')) {
        await this.prisma.systemSetting.deleteMany({ where: { key: this.getCryptographyMaterialKey(previousUrl) } });
      }
    }

    return {
      instanceId: lab.id,
      challengeId,
      challengeSlug: challenge.slug,
      targetUrl: lab.targetUrl,
      status: lab.status,
      startedAt: lab.startedAt,
      expiresAt: lab.expiresAt,
      secondsRemaining: Math.max(0, Math.ceil((lab.expiresAt.getTime() - Date.now()) / 1000)),
    };
  }

  private async getActiveArchive(userId: string, instanceId: string, run: string) {
    const lab = await this.prisma.labInstance.findFirst({
      where: {
        id: instanceId,
        userId,
        targetUrl: { in: [`/labs/crypto/${instanceId}/${run}`, `${WEB_PRACTICE_PATH}/${instanceId}/${run}`] },
        status: LabStatus.RUNNING,
        expiresAt: { gt: new Date() },
        challenge: { status: ChallengeStatus.PUBLISHED },
      },
      select: { targetUrl: true, challenge: { select: { title: true, slug: true, description: true } } },
    });
    if (lab?.targetUrl.startsWith(WEB_PRACTICE_PATH + '/')) {
      const exercise = getPracticeCase(lab.challenge.slug);
      if (!exercise || labTarget(lab.challenge.slug, ChallengeStatus.PUBLISHED) !== 'web-practice') {
        throw new NotFoundException('Web practice instance is unavailable.');
      }
      return { challenge: { ...lab.challenge, description: exercise.scenario }, puzzle: practiceArchive(lab.challenge.slug, exercise) };
    }
    const puzzle = lab && getCryptographyPuzzle(lab.challenge.slug);
    if (!lab || !puzzle) throw new NotFoundException('This instance is unavailable. Launch it from the challenge page.');
    return { challenge: lab.challenge, puzzle };
  }

  async getCryptographyArchive(userId: string, instanceId: string, run: string) {
    const { challenge, puzzle } = await this.getActiveArchive(userId, instanceId, run);
    const { files } = await this.buildPlayerArchive(userId, instanceId, run, challenge.slug, puzzle);
    return {
      ...challenge,
      archiveNote: puzzle.archiveNote,
      files: Object.keys(files),
      checkpoint: puzzle.checkpoint,
      suggestedTools: puzzle.suggestedTools,
    };
  }

  async getCryptographyDownload(userId: string, instanceId: string, run: string, filename: string) {
    const { challenge, puzzle } = await this.getActiveArchive(userId, instanceId, run);
    const { files } = await this.buildPlayerArchive(userId, instanceId, run, challenge.slug, puzzle);
    if (!Object.hasOwn(files, filename)) throw new NotFoundException('Archive file not found.');
    return files[filename];
  }

  async checkCryptographyAnswer(userId: string, instanceId: string, run: string, answer: string) {
    const { challenge, puzzle } = await this.getActiveArchive(userId, instanceId, run);
    if (!puzzle.checkpoint) throw new NotFoundException('This archive has no checkpoint.');

    const { answer: expected } = await this.buildPlayerArchive(userId, instanceId, run, challenge.slug, puzzle);
    const webPractice = labTarget(challenge.slug, ChallengeStatus.PUBLISHED) === 'web-practice';
    const submitted = webPractice ? answer.split(',').map(id => id.trim()).join(',') : answer;
    if (!expected || !matchesCryptographyAnswer(challenge.slug, expected, submitted)) return { correct: false };
    if (webPractice) {
      const flag = await this.webSessionFlag(userId, challenge.slug, `${WEB_PRACTICE_PATH}/${instanceId}/${run}`);
      if (!flag) throw new NotFoundException('This practice session has ended.');
      return { correct: true, flag };
    }
    return { correct: true, flag: this.computePlayerChallengeFlag(userId, challenge.slug).rawFlag };
  }

  private async generateTrainingKeyring() {
    return Promise.all(Array.from({ length: 3 }, async () => {
      const { privateKey } = await generateKeyPair('rsa', { modulusLength: 2048 });
      return privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    }));
  }

  private getCryptographyMaterialKey(targetUrl: string) {
    return `cryptography:training-rsa:${targetUrl}`;
  }

  private async buildPlayerArchive(
    userId: string, instanceId: string, run: string, slug: string, puzzle: PuzzleDefinition,
  ): Promise<PuzzlePackage> {
    const { rawFlag } = this.computePlayerChallengeFlag(userId, slug);
    const input: PuzzleInput = { flag: rawFlag, run: `${instanceId}:${run}`, secret: this.getLabSecret() };
    if (!puzzle.needsRsaKeys) return puzzle.build(input);

    // These private keys are deliberately downloadable puzzle fixtures. Store the keyring
    // and randomized OAEP ciphertext together so downloads stay paired across API restarts.
    const key = this.getCryptographyMaterialKey(`/labs/crypto/${instanceId}/${run}`);
    const setting = await this.prisma.systemSetting.findUnique({ where: { key }, select: { value: true } });
    if (setting) return puzzle.build({ ...input, ...JSON.parse(setting.value) });

    const rsaKeys = await this.generateTrainingKeyring();
    const initial = puzzle.build({ ...input, rsaKeys });
    const rsaWrapped = Buffer.from(initial.files['wrapped-key.bin']).toString('base64');
    await this.getActiveArchive(userId, instanceId, run);
    await this.prisma.systemSetting.createMany({
      data: { key, value: JSON.stringify({ rsaKeys, rsaWrapped }), description: 'Downloadable RSA training fixtures for a cryptography run' },
      skipDuplicates: true,
    });
    const saved = await this.prisma.systemSetting.findUnique({ where: { key }, select: { value: true } });
    try {
      await this.getActiveArchive(userId, instanceId, run);
    } catch (error) {
      if (error instanceof NotFoundException) {
        await this.prisma.systemSetting.deleteMany({ where: { key } });
      }
      throw error;
    }
    if (!saved) throw new NotFoundException('The archive is no longer available.');
    return puzzle.build({ ...input, ...JSON.parse(saved.value) });
  }

  async getAdminCryptographyCatalog() {
    const challenges = await this.prisma.challenge.findMany({
      where: { category: { slug: 'cryptography' } },
      select: {
        slug: true, title: true, difficulty: true, points: true, status: true,
        _count: { select: { progress: { where: { status: 'SOLVED' } } } },
      },
      orderBy: [{ difficulty: 'asc' }, { title: 'asc' }],
    });
    return challenges.map(({ _count, ...challenge }) => ({ ...challenge, solves: _count.progress }));
  }

  async previewAdminCryptographyPuzzle(slug: string) {
    const puzzle = getCryptographyPuzzle(slug);
    const challenge = puzzle && await this.prisma.challenge.findUnique({
      where: { slug: canonicalCryptographySlug(slug) },
      select: {
        title: true, slug: true, description: true, difficulty: true, points: true, status: true,
        hints: { orderBy: { order: 'asc' }, select: { title: true, content: true } },
      },
    });
    if (!puzzle || !challenge) throw new NotFoundException('Cryptography challenge not found.');
    const flag = `WEBSEC{admin_preview_${challenge.slug.replace(/-/g, '_')}_${crypto.randomBytes(8).toString('hex')}}`;
    const input = { flag, run: crypto.randomUUID(), secret: this.getLabSecret() };
    const demo = puzzle.build(puzzle.needsRsaKeys ? { ...input, rsaKeys: await this.generateTrainingKeyring() } : input);
    return {
      ...challenge,
      archiveNote: puzzle.archiveNote,
      checkpoint: puzzle.checkpoint,
      suggestedTools: puzzle.suggestedTools,
      solution: puzzle.solution,
      sampleFlag: flag,
      sampleAnswer: demo.answer,
      files: Object.entries(demo.files).map(([name, data]) => ({
        name,
        data: Buffer.from(data).toString('base64'),
        isText: typeof data === 'string',
      })),
    };
  }

  async stopLab(userId: string, challengeId: string) {
    const lab = await this.getStatus(userId, challengeId);
    if (labTarget(lab.challengeSlug, ChallengeStatus.PUBLISHED) === 'worker') {
      if (lab.unavailableReason) throw new ServiceUnavailableException(lab.unavailableReason);
      const result = await hostedSession(userId, { id: lab.challengeId, slug: lab.challengeSlug }, 'stop');
      return { success: true, status: result.status, message: 'Lab instance stopped.' };
    }
    if (lab.status !== LabStatus.RUNNING || !lab.instanceId) {
      return { success: true, status: lab.status, message: 'Lab is not running.' };
    }

    const stoppedAt = new Date();
    const { count } = await this.prisma.labInstance.updateMany({
      where: {
        id: lab.instanceId,
        userId,
        challengeId: lab.challengeId,
        status: LabStatus.RUNNING,
        expiresAt: { gt: stoppedAt },
      },
      data: { status: LabStatus.STOPPED, stoppedAt },
    });
    if (count === 0) {
      const status = (await this.getStatus(userId, challengeId)).status;
      return { success: status !== LabStatus.RUNNING, status, message: 'Lab status changed. Refresh and try again.' };
    }

    this.activeInstanceFlags.delete(lab.instanceId);
    if (lab.challengeSlug === 'envelope-locker' && lab.targetUrl) {
      await this.prisma.systemSetting.deleteMany({ where: { key: this.getCryptographyMaterialKey(lab.targetUrl) } });
    }
    return {
      success: true,
      status: LabStatus.STOPPED,
      message: 'Lab instance stopped.',
    };
  }

  /**
   * Compatibility wrapper for resetLab
   */
  async resetLab(
    userId: string,
    challengeId: string,
  ): Promise<LabInstanceResponse> {
    return this.getOrCreatePlayerTarget(userId, challengeId);
  }

  /**
   * Extend an active running lab session by 15 minutes
   */
  async extendLab(
    userId: string,
    challengeIdOrSlug: string,
    minutes: number = EXTENSION_MINUTES,
  ): Promise<LabInstanceResponse> {
    const challenge = await this.prisma.challenge.findFirst({
      where: {
        OR: [{ id: challengeIdOrSlug }, { slug: canonicalCryptographySlug(challengeIdOrSlug) }],
      },
      select: { id: true, slug: true, status: true },
    });

    if (!challenge) {
      throw new NotFoundException(`Challenge '${challengeIdOrSlug}' not found`);
    }

    const target = labTarget(challenge.slug, challenge.status);
    if (target === 'preview') throw new ServiceUnavailableException(unavailableReason(challenge.slug));
    if (target === 'worker') return hostedSession(userId, challenge, 'extend');
    const now = Date.now();
    const lab = await this.findPlayerSession(userId, challenge);

    if (!lab || lab.status !== LabStatus.RUNNING || lab.expiresAt.getTime() <= now) {
      throw new BadRequestException(
        'Cannot extend an inactive or expired lab instance. Launch a new instance first.',
      );
    }

    const nextExpiresAt = new Date(lab.expiresAt.getTime() + minutes * 60_000);
    const { count } = await this.prisma.labInstance.updateMany({
      where: {
        id: lab.id,
        userId,
        challengeId: challenge.id,
        status: LabStatus.RUNNING,
        expiresAt: { gt: new Date(now) },
      },
      data: { expiresAt: nextExpiresAt },
    });

    if (count === 0) {
      throw new BadRequestException(
        'Lab session is no longer active. Launch a new instance to continue.',
      );
    }

    return {
      instanceId: lab.id,
      challengeId: challenge.id,
      challengeSlug: challenge.slug,
      targetUrl: lab.targetUrl || `/api/v1/targets/${lab.id}`,
      status: LabStatus.RUNNING,
      startedAt: lab.startedAt,
      expiresAt: nextExpiresAt,
      secondsRemaining: Math.max(0, Math.ceil((nextExpiresAt.getTime() - Date.now()) / 1000)),
    };
  }

  private findPlayerSession(userId: string, challenge: { id: string; slug: string; status: ChallengeStatus }) {
    const path = webSessionPath(labTarget(challenge.slug, challenge.status));
    return this.prisma.labInstance.findUnique({
      where: {
        userId_challengeId: { userId, challengeId: challenge.id },
        ...(path ? { targetUrl: { startsWith: path + '/' } } : {}),
      },
      select: {
        id: true,
        status: true,
        targetUrl: true,
        startedAt: true,
        expiresAt: true,
      },
    });
  }

  async getStatus(
    userId: string,
    challengeIdOrSlug: string,
  ): Promise<LabStatusResponse> {
    const challenge = await this.prisma.challenge.findFirst({
      where: {
        OR: [{ id: challengeIdOrSlug }, { slug: canonicalCryptographySlug(challengeIdOrSlug) }],
      },
      select: { id: true, slug: true, status: true },
    });

    if (!challenge) {
      throw new NotFoundException(`Challenge '${challengeIdOrSlug}' not found`);
    }
    const target = labTarget(challenge.slug, challenge.status);
    if (target === 'preview' || target === 'worker') {
      let reason = unavailableReason(challenge.slug);
      if (target === 'worker') {
        try { return await hostedSession(userId, challenge, 'status'); }
        catch (err) {
          if (!(err instanceof ServiceUnavailableException)) throw err;
          reason = 'The isolated lab worker is unavailable. Refresh to check again.';
        }
      }
      return {
        challengeId: challenge.id,
        challengeSlug: challenge.slug,
        instanceId: null,
        targetUrl: null,
        status: LabStatus.NOT_STARTED,
        startedAt: null,
        expiresAt: null,
        secondsRemaining: 0,
        unavailableReason: reason,
      };
    }

    const lab = await this.findPlayerSession(userId, challenge);
    const remainingMs = lab ? lab.expiresAt.getTime() - Date.now() : 0;
    const status =
      lab?.status === LabStatus.RUNNING && remainingMs <= 0
        ? LabStatus.EXPIRED
        : (lab?.status ?? LabStatus.NOT_STARTED);

    return {
      challengeId: challenge.id,
      challengeSlug: challenge.slug,
      instanceId: lab?.id ?? null,
      status,
      targetUrl: status === LabStatus.RUNNING ? lab?.targetUrl || null : null,
      startedAt: lab?.startedAt ?? null,
      expiresAt: lab?.expiresAt ?? null,
      secondsRemaining:
        status === LabStatus.RUNNING ? Math.ceil(remainingMs / 1000) : 0,
    };
  }

  async openHostedInstance(userId: string, slug: string, instanceId: string) {
    if (labTarget(slug, ChallengeStatus.PUBLISHED) !== 'worker') throw new NotFoundException();
    const challenge = await this.prisma.challenge.findFirst({
      where: { slug, status: ChallengeStatus.PUBLISHED }, select: { id: true, slug: true },
    });
    if (!challenge) throw new NotFoundException();
    return hostedDestination(userId, challenge, instanceId);
  }

  async webSessionFlag(userId: string, slug: string, targetUrl?: string) {
    const target = labTarget(slug, ChallengeStatus.PUBLISHED);
    const path = webSessionPath(target);
    if (!path) return null;
    const lab = await this.prisma.labInstance.findFirst({
      where: {
        userId, challenge: { slug, status: ChallengeStatus.PUBLISHED },
        status: LabStatus.RUNNING, expiresAt: { gt: new Date() },
        targetUrl: targetUrl ?? { startsWith: path + '/' },
      },
      select: { targetUrl: true },
    });
    if (!lab) return null;
    const token = crypto.createHmac('sha256', this.getLabSecret())
      .update(`websec:${target}:v1:${userId}:${lab.targetUrl}`).digest('hex');
    return `WEBSEC{${target === 'header-inspection' ? 'header' : 'review'}_${token}}`;
  }

  getRawFlagForInstance(instanceId: string): string | null {
    return this.activeInstanceFlags.get(instanceId) || null;
  }

  /**
   * Target Context Resolver:
   * Resolves target environment context by player and challenge.
   * Supports both:
   * 1. (username, challengeSlug)
   * 2. (singleIdentifier, currentUser) where singleIdentifier is either instanceId or challengeSlug
   */
  async resolveTargetContext(
    identifier1: string,
    identifier2?: string,
    currentUser?: any,
  ): Promise<{
    challenge: any;
    rawFlag: string;
    user: { id: string; username: string };
    effectiveSubpath?: string;
  } | null> {
    // 1. Check if identifier1 is an opaque LabInstance UUID / Token (No username in URL)
    const isUuid =
      identifier1 &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        identifier1,
      );

    if (isUuid) {
      try {
        const lab = await this.prisma.labInstance.findUnique({
          where: { id: identifier1 },
          include: {
            challenge: { include: { category: true } },
            user: { select: { id: true, username: true } },
          },
        });

        if (lab) {
          if (getCryptographyPuzzle(lab.challenge?.slug)) return null;
          if (lab.status !== LabStatus.RUNNING || lab.expiresAt.getTime() <= Date.now()) {
            return null;
          }
          const { rawFlag } = this.computePlayerChallengeFlag(
            lab.user.id,
            lab.challenge.slug,
          );
          const effectiveSubpath = identifier2 ? `/${identifier2}` : '';
          return {
            challenge: lab.challenge,
            rawFlag,
            user: lab.user,
            effectiveSubpath,
          };
        }
      } catch (labErr: any) {
        this.logger.warn(`Could not query lab_instances: ${labErr.message}`);
        return null;
      }
    }

    // 2. Check if identifier1 is a Challenge slug (e.g. /targets/sql-injection-auth-bypass/api/login)
    const directChallenge = await this.prisma.challenge.findFirst({
      where: {
        OR: [{ slug: identifier1 }, { id: identifier1 }],
      },
      include: { category: true },
    });

    if (directChallenge) {
      if (getCryptographyPuzzle(directChallenge.slug)) return null;
      // identifier1 was the challenge slug!
      // In this case, identifier2 (if provided) is actually part of the target subpath
      const user = currentUser || (await this.getDefaultUser());
      if (!user) return null;

      const { rawFlag } = this.computePlayerChallengeFlag(
        user.id,
        directChallenge.slug,
      );

      const effectiveSubpath = identifier2 ? `/${identifier2}` : '';
      return {
        challenge: directChallenge,
        rawFlag,
        user,
        effectiveSubpath,
      };
    }

    // 3. Fallback: check if identifier1 is a user & identifier2 is a challenge
    if (identifier1 && identifier2) {
      const user = await this.prisma.user.findFirst({
        where: {
          OR: [{ username: identifier1 }, { id: identifier1 }],
        },
        select: { id: true, username: true },
      });

      const challenge = await this.prisma.challenge.findFirst({
        where: {
          OR: [{ slug: identifier2 }, { id: identifier2 }],
        },
        include: { category: true },
      });

      if (user && challenge) {
        if (getCryptographyPuzzle(challenge.slug)) return null;
        const { rawFlag } = this.computePlayerChallengeFlag(
          user.id,
          challenge.slug,
        );
        return { challenge, rawFlag, user };
      }
    }

    return null;
  }

  private async getDefaultUser(): Promise<{
    id: string;
    username: string;
  } | null> {
    const player = await this.prisma.user.findFirst({
      where: { role: 'USER' },
      select: { id: true, username: true },
    });
    if (player) return player;

    return this.prisma.user.findFirst({
      select: { id: true, username: true },
    });
  }
}
